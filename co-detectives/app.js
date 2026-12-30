/* 合议侦探 · 交互层（原生 DOM，无构建；单人入口与联机入口共用） */
(function () {
  'use strict';

  const CASES = window.CD_CASES || {};
  let CD = null;
  const G = window.CDG;
  const app = document.getElementById('app');
  const STORAGE_KEY = 'co-detectives-save-v1';
  const CASE_STORE_KEY = 'co-detectives-case';
  const ONLINE_SESSION_KEY = 'co-detectives-online';
  const MUSIC_STORE_KEY = 'co-detectives-music';
  const PANO_STORE_KEY = 'co-detectives-pano';
  const ROOM3D_STORE_KEY = 'co-detectives-room3d';
  const SCENE_TIP_STORE_KEY = 'co-detectives-scene-tip';
  const LETTER_STORE_KEY = 'co-detectives-letters';
  const ONLINE_ONLY = !!window.CD_ONLINE_ONLY;
  const OS = window.CDOnline || null;
  const OC = window.CDOnlineController || null;

  if (!G || !Object.keys(CASES).length) {
    app.innerHTML = '<div class="fatal">案件数据或引擎加载失败，请检查脚本引用。</div>';
    return;
  }
  if (ONLINE_ONLY && (!OS || !OC)) {
    app.innerHTML = '<div class="fatal">联机模块加载失败，请检查脚本引用。</div>';
    return;
  }

  let state = null;
  const ui = {
    screen: 'cases',
    modal: null,
    modalStack: [],
    suspectId: null,
    boardTab: 'evidence',
    pairSelected: [],
    inferenceMsg: null,
    puzzleError: null,
    reportError: null,
    doorError: null,
    onlineError: '',
    lastAsked: null,
    focusSel: null,
    renderedLocation: null,
    panoFailed: false,
    room3dFailed: false,
    sceneTipCollapsed: sceneTipCollapsedPref(),
    letterNewIds: []
  };
  let panoSyncSeq = 0;
  let room3dSyncSeq = 0;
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
    report: '<path d="M12 4v15.5M7.5 19.5h9M5.5 8h13M5.5 8 3 14h5zM18.5 8 16 14h5z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'
  };

  function roleMark(id) { return ROLE_MARK[id] || '案'; }
  function ico(name) {
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICON_PATH[name] || '') + '</svg>';
  }

  /* ---------- 案卷背景音乐 ---------- */

  let bgmAudio = null;
  let bgmSrc = '';
  let musicUnlockBound = false;

  function musicEnabled() {
    try { return window.localStorage.getItem(MUSIC_STORE_KEY) !== 'off'; } catch (e) { return true; }
  }

  function saveMusicEnabled(on) {
    try { window.localStorage.setItem(MUSIC_STORE_KEY, on ? 'on' : 'off'); } catch (e) {}
  }

  function musicAvailable() { return !!(CD && CD.bgm); }

  function musicShouldPlay() {
    return musicAvailable() && musicEnabled() && ui.screen !== 'cases';
  }

  function musicBtnHTML(extraClass) {
    if (!musicAvailable()) return '';
    const on = musicEnabled();
    const label = on ? '关闭背景音乐' : '开启背景音乐';
    const cls = 'music-btn' + (extraClass ? ' ' + extraClass : '') + (on ? '' : ' is-off');
    return '<button type="button" class="' + cls + '" data-act="toggle-music" aria-label="' + label + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + label + '">'
      + '<svg class="ico ico-music-on" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
      + '<path d="M9.5 18V6.2l9-2v11.6"/><circle cx="6.8" cy="18" r="2.7"/><circle cx="15.8" cy="15.8" r="2.7"/></svg>'
      + '<svg class="ico ico-music-off" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
      + '<path d="M9.5 18V6.2l9-2v11.6"/><circle cx="6.8" cy="18" r="2.7"/><circle cx="15.8" cy="15.8" r="2.7"/><path d="M4 4l16 16"/></svg>'
      + '</button>';
  }

  function ensureBgmAudio() {
    if (bgmAudio) return bgmAudio;
    const el = document.createElement('audio');
    el.id = 'case-bgm';
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0.5;
    document.body.appendChild(el);
    bgmAudio = el;
    return el;
  }

  function bindMusicUnlock() {
    if (musicUnlockBound) return;
    musicUnlockBound = true;
    const unlock = function () {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      musicUnlockBound = false;
      syncMusic();
    };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
  }

  function updateMusicButtons() {
    const on = musicEnabled();
    const label = on ? '关闭背景音乐' : '开启背景音乐';
    document.querySelectorAll('[data-act="toggle-music"]').forEach(function (btn) {
      btn.classList.toggle('is-off', !on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    });
  }

  function syncMusic() {
    const allowed = musicShouldPlay();
    if (!allowed) {
      if (bgmAudio) {
        if (!bgmAudio.paused) bgmAudio.pause();
        if (!musicAvailable() || ui.screen === 'cases') {
          try { bgmAudio.currentTime = 0; } catch (e) {}
        }
      }
      updateMusicButtons();
      return;
    }
    const audio = ensureBgmAudio();
    const src = CD.bgm;
    if (bgmSrc !== src) {
      bgmSrc = src;
      audio.src = src;
      audio.load();
    }
    if (audio.paused) {
      let p = null;
      try { p = audio.play(); } catch (e) {}
      if (p && typeof p.catch === 'function') {
        p.catch(function () { bindMusicUnlock(); });
      }
    }
    updateMusicButtons();
  }

  function toggleMusic() {
    const next = !musicEnabled();
    saveMusicEnabled(next);
    if (!next && bgmAudio) {
      try { bgmAudio.pause(); } catch (e) {}
    } else if (next) {
      syncMusic();
    }
    updateMusicButtons();
    showToast(next ? '背景音乐已开启' : '背景音乐已关闭');
  }

  let letterSfxCtx = null;
  let letterSfxLast = 0;
  function playLetterChirp() {
    if (!musicEnabled()) return;
    const nowMs = Date.now();
    if (nowMs - letterSfxLast < 1200) return;
    letterSfxLast = nowMs;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!letterSfxCtx) letterSfxCtx = new AC();
      const ctx = letterSfxCtx;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (e) {}
      }
      const t0 = ctx.currentTime + 0.01;
      const notes = [
        { at: 0, dur: 0.11, f0: 2100, f1: 3000 },
        { at: 0.14, dur: 0.09, f0: 2800, f1: 1900 },
        { at: 0.27, dur: 0.15, f0: 1900, f1: 2700 }
      ];
      notes.forEach(function (n) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        const t = t0 + n.at;
        osc.frequency.setValueAtTime(n.f0, t);
        osc.frequency.exponentialRampToValueAtTime(n.f1, t + n.dur);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.06, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + n.dur + 0.02);
      });
    } catch (e) {}
  }

  /* ---------- 基础工具 ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 案卷目录 / 路由 ---------- */

  function caseList() {
    return Object.keys(CASES).map(function (k) { return CASES[k]; }).filter(function (c) {
      return !!(c && c.id);
    });
  }

  function caseNo(c) {
    const idx = caseList().indexOf(c);
    return String(idx >= 0 ? idx + 1 : 1).padStart(3, '0');
  }

  function caseParam() {
    try {
      const m = /[?&]case=([^&#]+)/.exec(location.search || '');
      const id = m ? decodeURIComponent(m[1]) : '';
      return id && CASES[id] ? id : '';
    } catch (e) { return ''; }
  }

  function roomParamCode() {
    try {
      const m = /[?&]room=(\d{4})(?:&|$)/.exec(location.search || '');
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function replaceQuery(opt) {
    const o = opt || {};
    try {
      const url = new URL(location.href);
      url.searchParams.delete('case');
      url.searchParams.delete('room');
      if (o.caseId) url.searchParams.set('case', o.caseId);
      if (o.room) url.searchParams.set('room', o.room);
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {}
  }

  function storedCaseId() {
    try {
      const id = window.localStorage.getItem(CASE_STORE_KEY);
      return id && CASES[id] ? id : '';
    } catch (e) { return ''; }
  }

  function readSavedSessionRoom() {
    try {
      const raw = window.localStorage.getItem(ONLINE_SESSION_KEY);
      if (!raw) return '';
      const s = JSON.parse(raw);
      return s && s.room ? String(s.room) : '';
    } catch (e) { return ''; }
  }

  function applyDocumentMeta() {
    const suffix = ONLINE_ONLY ? '（联机版）' : '';
    document.title = (CD && ui.screen !== 'cases')
      ? ('合议侦探 · ' + CD.title + suffix)
      : ('合议侦探' + suffix);
  }

  function setCase(caseId, opt) {
    const o = opt || {};
    const c = CASES[caseId];
    if (!c) return false;
    CD = c;
    const openSuspect = (CD.suspects || []).find(function (s) { return !s.unlock; }) || (CD.suspects && CD.suspects[0]);
    ui.suspectId = openSuspect ? openSuspect.id : null;
    ui.panoFailed = false;
    ui.room3dFailed = false;
    ui.letterNewIds = [];
    letterNotified = {};
    try { window.localStorage.setItem(CASE_STORE_KEY, caseId); } catch (e) {}
    applyDocumentMeta();
    if (o.url !== false) replaceQuery({ caseId: caseId, room: o.keepRoom ? roomParamCode() : '' });
    return true;
  }

  function ensureCaseFor(caseId) {
    if (!caseId || !CASES[caseId]) return false;
    if (CD && CD.id === caseId) return true;
    return setCase(caseId, { keepRoom: true });
  }

  function roleOf(id) { return CD.roles.find(function (r) { return r.id === id; }) || null; }
  function evidenceOf(id) { return CD.evidences.find(function (e) { return e.id === id; }) || null; }
  function suspectOf(id) { return (CD.suspects || []).find(function (s) { return s.id === id; }) || null; }
  function suspectLockFor(id) { return state ? G.suspectLockInfo(state, CD, id) : null; }
  function availableSuspectId() {
    const list = CD.suspects || [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (state ? !suspectLockFor(s.id) : !s.unlock) return s.id;
    }
    return list[0] ? list[0].id : null;
  }
  function resolveSuspectId(id) {
    if (id && suspectOf(id) && !suspectLockFor(id)) return id;
    return availableSuspectId();
  }
  function locationOf(id) { return CD.locations.find(function (l) { return l.id === id; }) || null; }
  function typeKey(t) { return TYPE_CLASS[t] || 'doc'; }
  function isEscapeMode() {
    return !!CD && (CD.mode === 'escape' || (Array.isArray(CD.items) && CD.items.length > 0) || (Array.isArray(CD.doors) && CD.doors.length > 0));
  }
  function hasDeadline() { return !!(CD && CD.clock && Number(CD.clock.deadline) > 0); }
  function isDoorNav() { return !!(CD && CD.navMode === 'doors'); }
  function noInterrogation() { return !!(CD && CD.noInterrogation); }
  function lettersEnabled() { return !!(CD && Array.isArray(CD.letters) && CD.letters.length); }
  function visibleHotspotsIn(loc) {
    if (!loc || !state) return [];
    return G.visibleHotspots ? G.visibleHotspots(state, CD, loc) : (loc.hotspots || []);
  }
  function escapeItems() { return (CD && Array.isArray(CD.items)) ? CD.items : []; }
  function escapeDoors() { return (CD && Array.isArray(CD.doors)) ? CD.doors : []; }
  function itemOf(id) { return escapeItems().find(function (it) { return it.id === id; }) || null; }
  function doorOf(id) { return escapeDoors().find(function (d) { return d.id === id; }) || null; }
  function deadlineFlag() {
    return (CD && CD.clock && CD.clock.deadlineFlag) || 'oxygen-restored';
  }
  function deadlineOf() {
    return (CD && CD.clock && Number(CD.clock.deadline) > 0) ? Number(CD.clock.deadline) : ((CD && CD.clock && CD.clock.budget) || 0);
  }
  function isTimedOutNow() { return !!(state && CD && isEscapeMode() && G.isTimedOut(state, CD)); }
  function isOxygenRestored() { return !!(state && isEscapeMode() && G.hasFlag(state, deadlineFlag())); }
  function oxygenView() {
    const time = G.getClock(state);
    const deadline = deadlineOf();
    if (isOxygenRestored()) {
      return {
        cls: 'is-restored',
        main: '<span class="pill-label">供氧</span><b>已恢复</b>',
        pct: 100,
        title: '供氧已恢复 · 已用时 ' + time + ' 分钟'
      };
    }
    const left = Math.max(0, deadline - time);
    const danger = isTimedOutNow() || left <= 15;
    const warn = !danger && left <= 30;
    return {
      cls: danger ? 'is-danger' : (warn ? 'is-warn' : ''),
      main: '<span class="pill-label">供氧</span><b>' + left + '</b><i>分钟</i>',
      pct: Math.max(0, Math.min(100, Math.round(left / deadline * 100))),
      title: '供氧剩余 ' + left + ' 分钟 · 已用时 ' + time + '/' + deadline + ' 分钟'
    };
  }
  function lockedDoorFor(locId) {
    if (!state || !isEscapeMode() || !locId || locId === state.location) return null;
    return escapeDoors().find(function (d) {
      const c = d.connects || {};
      const covered = (c.from === state.location && c.to === locId) || (c.to === state.location && c.from === locId);
      return covered && !G.doorStatus(state, CD, d.id).open;
    }) || null;
  }
  function hasRoomFlow() {
    return !!(CD && G.hasRoomFlow && G.hasRoomFlow(CD));
  }
  function roomLockFor(locId) {
    if (!state || !hasRoomFlow() || !locId || locId === state.location) return null;
    return G.roomLockInfo(state, CD, locId);
  }
  function locTabInfo(l) {
    const vis = visibleHotspotsIn(l);
    const done = vis.filter(function (h) { return !!state.searched[h.id]; }).length;
    const visited = state.visitedLocations.indexOf(l.id) >= 0;
    const lockedDoor = lockedDoorFor(l.id);
    const roomLock = roomLockFor(l.id);
    const active = l.id === state.location;
    const locked = !!(lockedDoor || roomLock);
    let meta;
    let label;
    if (lockedDoor) {
      meta = '门禁锁定';
      label = '门禁锁定';
    } else if (roomLock) {
      meta = '顺序未解锁';
      label = roomLock.message;
    } else {
      meta = visited ? '已查 ' + done + '/' + vis.length : '首次 -' + CD.clock.costs.move + ' 分钟';
      label = '';
    }
    return {
      done: done, visited: visited, active: active, locked: locked,
      lockedDoor: lockedDoor, roomLock: roomLock, meta: meta, label: label
    };
  }
  function doorForHotspot(loc, h) {
    if (!loc || !h || !isEscapeMode()) return null;
    const compact = function (s) { return String(s || '').replace(/[^a-z0-9]/gi, '').toLowerCase(); };
    return escapeDoors().find(function (d) {
      if (d.at !== loc.id) return false;
      return d.name === h.name || h.id === d.id || compact(h.id).indexOf(compact(d.id)) >= 0;
    }) || null;
  }
  function itemSourceInfo(itemId) {
    for (let i = 0; i < CD.locations.length; i++) {
      const loc = CD.locations[i];
      const h = (loc.hotspots || []).find(function (x) { return x.item === itemId; });
      if (h) return { loc: loc, hotspot: h, text: loc.name + ' · ' + h.name };
    }
    return null;
  }
  function flagLabel(flagId) {
    if (flagId === 'oxygen-restored') return '恢复供氧';
    return flagId;
  }
  function letterReadStore() {
    try {
      const raw = window.localStorage.getItem(LETTER_STORE_KEY + ':' + (CD ? CD.id : ''));
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { return {}; }
  }
  function saveLetterReadStore(obj) {
    try { window.localStorage.setItem(LETTER_STORE_KEY + ':' + (CD ? CD.id : ''), JSON.stringify(obj)); } catch (e) {}
  }
  function clearLetterReadStore() {
    try { window.localStorage.removeItem(LETTER_STORE_KEY + ':' + (CD ? CD.id : '')); } catch (e) {}
  }
  function visibleLettersNow() {
    if (!state || !lettersEnabled() || !G.visibleLetters) return [];
    return G.visibleLetters(state, CD);
  }
  function unreadLetters() {
    const read = letterReadStore();
    return visibleLettersNow().filter(function (l) { return !read[l.id]; });
  }
  let letterNotified = {};
  function resetLetterNotified(primeAll) {
    letterNotified = {};
    if (primeAll) visibleLettersNow().forEach(function (l) { letterNotified[l.id] = true; });
  }
  function syncLetterNotifications(announce) {
    if (!lettersEnabled() || !state) return;
    const vis = visibleLettersNow();
    const fresh = vis.filter(function (l) { return !letterNotified[l.id]; });
    vis.forEach(function (l) { letterNotified[l.id] = true; });
    updateLetterDot();
    if (fresh.length && announce) {
      showToast('新的密信：' + fresh[fresh.length - 1].title + '（点击「密信」查看）');
      playLetterChirp();
    }
  }
  function updateLetterDot() {
    const n = unreadLetters().length;
    app.querySelectorAll('[data-letter-dot]').forEach(function (dot) {
      dot.hidden = !n;
      dot.textContent = n ? String(n) : '';
    });
  }
  function missingRequireFlags() {
    const req = (CD && CD.solution && Array.isArray(CD.solution.requireFlags)) ? CD.solution.requireFlags : [];
    if (!isEscapeMode() || !state || !req.length) return [];
    return req.filter(function (f) { return !G.hasFlag(state, f); });
  }
  function foundEvidences() {
    const order = {};
    CD.evidences.forEach(function (e, i) { order[e.id] = i; });
    return CD.evidences.filter(function (e) { return !!state.evidences[e.id]; }).sort(function (a, b) {
      const ta = state.evidences[a.id] && state.evidences[a.id].t;
      const tb = state.evidences[b.id] && state.evidences[b.id].t;
      const ha = typeof ta === 'number' && isFinite(ta);
      const hb = typeof tb === 'number' && isFinite(tb);
      if (ha && hb && ta !== tb) return tb - ta;
      if (ha !== hb) return ha ? -1 : 1;
      return order[a.id] - order[b.id];
    });
  }
  function foundEvCount() { return state ? Object.keys(state.evidences).length : 0; }
  function isAnswered(q, v) { return q.type === 'multi' ? (Array.isArray(v) && v.length > 0) : !!v; }

  /* ---------- 360° 全景 ---------- */

  function panoQueryPref() {
    try {
      const m = /[?&]pano=(0|1)(?:&|$)/.exec(location.search || '');
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function clearPanoQuery() {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('pano')) {
        url.searchParams.delete('pano');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch (e) {}
  }

  function panoPrefEnabled() {
    const q = panoQueryPref();
    if (q) return q === '1';
    try { return window.localStorage.getItem(PANO_STORE_KEY) !== '0'; } catch (e) { return true; }
  }

  function savePanoPref(on) {
    try { window.localStorage.setItem(PANO_STORE_KEY, on ? '1' : '0'); } catch (e) {}
  }

  function caseHasPanorama() {
    return !!(CD && Array.isArray(CD.locations) && CD.locations.length
      && CD.locations.every(function (l) {
        return l && l.panorama && Array.isArray(l.panorama.nodes) && l.panorama.nodes.length > 0;
      }));
  }

  function canUsePano() {
    return !!(state && ui.screen === 'play' && caseHasPanorama() && panoPrefEnabled()
      && !ui.panoFailed && window.CDPano && typeof window.CDPano.mount === 'function');
  }

  function panoRoleIds() {
    if (!CD) return [];
    if (!isOnlineGame()) return (CD.roles || []).map(function (r) { return r.id; });
    const ids = myRoleIds();
    return Array.isArray(ids) ? ids.slice() : [];
  }

  function panoToggleBtnHTML() {
    if (!state || ui.screen !== 'play' || !caseHasPanorama() || ui.panoFailed) return '';
    if (canUseRoom3d()) return '';
    const on = canUsePano();
    return '<button type="button" class="scene-view-btn" data-act="toggle-pano" aria-pressed="' + (on ? 'true' : 'false') + '" title="'
      + (on ? '切换到 2D 场景图' : '开启 360° 全景') + '">'
      + (on ? '切换为 2D 场景' : '开启 360° 全景') + '</button>';
  }

  function sceneViewRowHTML() {
    const btns = room3dToggleBtnHTML() + panoToggleBtnHTML();
    return btns ? '<div class="scene-view-row">' + btns + '</div>' : '';
  }

  function togglePano() {
    if (!state || ui.screen !== 'play' || !caseHasPanorama() || ui.panoFailed) return;
    const enable = !canUsePano();
    clearPanoQuery();
    savePanoPref(enable);
    render();
    showToast(enable ? '已切换为 360° 全景' : '已切换为 2D 场景');
  }

  function handlePanoFallback(reason) {
    if (ui.panoFailed) return;
    ui.panoFailed = true;
    if (ui.screen === 'play' && state) {
      render();
      let msg = '全景不可用，已切换为 2D 场景';
      if (reason === 'webgl') msg = '当前浏览器未启用 WebGL，全景不可用，已切换为 2D 场景';
      else if (reason === 'texture') msg = '全景贴图加载失败，全景不可用，已切换为 2D 场景';
      else if (reason === 'import') msg = '全景引擎加载失败，全景不可用，已切换为 2D 场景';
      showToast(msg);
    }
  }

  function syncPano() {
    if (!window.CDPano || typeof window.CDPano.mount !== 'function') {
      if (window.CDPano && typeof window.CDPano.unmount === 'function') window.CDPano.unmount();
      return;
    }
    const stage = canUsePano() ? app.querySelector('[data-pano-mount]') : null;
    if (!stage) {
      if (typeof window.CDPano.unmount === 'function') window.CDPano.unmount();
      return;
    }
    const loc = locationOf(state.location);
    if (!loc || !loc.panorama) {
      window.CDPano.unmount();
      return;
    }
    const seq = ++panoSyncSeq;
    let ret;
    try {
      ret = window.CDPano.mount(stage, {
        location: loc,
        state: state,
        roles: panoRoleIds(),
        onHotspotTap: function (hotspotId) {
          if (seq !== panoSyncSeq) return;
          if (isTimedOutNow()) return;
          openHotspot(hotspotId);
        },
        onFallback: function (reason) {
          if (seq !== panoSyncSeq) return;
          handlePanoFallback(reason);
        }
      });
    } catch (e) {
      handlePanoFallback('init');
      return;
    }
    if (ret && typeof ret.then === 'function') {
      ret.then(function (ok) {
        if (ok) return;
        if (seq !== panoSyncSeq) return;
        handlePanoFallback('init');
      }, function () {
        if (seq !== panoSyncSeq) return;
        handlePanoFallback('init');
      });
    }
  }

  /* ---------- 3D 房间漫游（原型） ---------- */

  function room3dQueryPref() {
    try {
      const m = /[?&]room3d=(0|1)(?:&|$)/.exec(location.search || '');
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function clearRoom3dQuery() {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('room3d')) {
        url.searchParams.delete('room3d');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch (e) {}
  }

  function room3dPrefEnabled() {
    const q = room3dQueryPref();
    if (q) return q === '1';
    try { return window.localStorage.getItem(ROOM3D_STORE_KEY) !== '0'; } catch (e) { return true; }
  }

  function saveRoom3dPref(on) {
    try { window.localStorage.setItem(ROOM3D_STORE_KEY, on ? '1' : '0'); } catch (e) {}
  }

  function sceneTipCollapsedPref() {
    try { return window.localStorage.getItem(SCENE_TIP_STORE_KEY) === '1'; } catch (e) { return false; }
  }

  function saveSceneTipPref(collapsed) {
    try { window.localStorage.setItem(SCENE_TIP_STORE_KEY, collapsed ? '1' : '0'); } catch (e) {}
  }

  function toggleSceneTip() {
    if (!state || ui.screen !== 'play') return;
    ui.sceneTipCollapsed = !ui.sceneTipCollapsed;
    saveSceneTipPref(ui.sceneTipCollapsed);
    const root = app.querySelector('.scene-tip');
    if (!root) return;
    const collapsed = !!ui.sceneTipCollapsed;
    root.classList.toggle('is-collapsed', collapsed);
    const btn = root.querySelector('[data-act="toggle-scene-tip"]');
    if (btn) {
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      const label = btn.querySelector('.scene-tip-toggle-label');
      if (label) label.textContent = collapsed ? '展开' : '收起';
    }
    const body = root.querySelector('.scene-tip-body');
    if (body) body.hidden = collapsed;
  }

  function room3dDefFor(loc) {
    if (!loc) return null;
    const rooms = window.CD_ROOM3D_ROOMS;
    const def = rooms && rooms[loc.id];
    return def && typeof def.build === 'function' ? def : null;
  }

  function canUseRoom3d() {
    if (!state || ui.screen !== 'play' || ui.room3dFailed || ui.panoFailed) return false;
    if (!room3dPrefEnabled()) return false;
    if (!window.CDRoom3D || typeof window.CDRoom3D.mount !== 'function') return false;
    return !!room3dDefFor(locationOf(state.location));
  }

  function room3dToggleBtnHTML() {
    if (!state || ui.screen !== 'play' || ui.panoFailed || ui.room3dFailed) return '';
    const loc = locationOf(state.location);
    if (!room3dDefFor(loc) || !window.CDRoom3D || typeof window.CDRoom3D.mount !== 'function') return '';
    if (canUseRoom3d()) return '';
    return '<button type="button" class="scene-view-btn scene-view-btn-3d" data-act="toggle-room3d" aria-pressed="false" title="开启 3D 漫游">开启 3D 漫游</button>';
  }

  function toggleRoom3d() {
    if (!state || ui.screen !== 'play' || ui.room3dFailed) return;
    const loc = locationOf(state.location);
    if (!room3dDefFor(loc)) return;
    const enable = !canUseRoom3d();
    clearRoom3dQuery();
    saveRoom3dPref(enable);
    render();
    showToast(enable ? '已开启 3D 漫游' : '已退出 3D 漫游');
  }

  function handleRoom3dFallback(reason) {
    if (ui.room3dFailed) return;
    ui.room3dFailed = true;
    if (reason === 'webgl') ui.panoFailed = true;
    if (ui.screen === 'play' && state) {
      const toPano = reason !== 'webgl' && canUsePano();
      render();
      const target = toPano ? '已切换为 360° 全景' : '已切换为 2D 场景';
      let msg = '3D 房间不可用，' + target;
      if (reason === 'webgl') msg = '当前浏览器未启用 WebGL，3D 房间不可用，' + target;
      else if (reason === 'import') msg = '3D 引擎加载失败，3D 房间不可用，' + target;
      else if (reason === 'init') msg = '3D 房间初始化失败，3D 房间不可用，' + target;
      else if (reason === 'context-lost') msg = '3D 画面上下文丢失，3D 房间不可用，' + target;
      showToast(msg);
    }
  }

  function syncRoom3d() {
    if (!window.CDRoom3D || typeof window.CDRoom3D.mount !== 'function') {
      if (window.CDRoom3D && typeof window.CDRoom3D.unmount === 'function') window.CDRoom3D.unmount();
      return;
    }
    const stage = canUseRoom3d() ? app.querySelector('[data-room3d-mount]') : null;
    if (!stage) {
      room3dSyncSeq++;
      if (typeof window.CDRoom3D.unmount === 'function') window.CDRoom3D.unmount();
      return;
    }
    const loc = locationOf(state.location);
    if (!loc) {
      room3dSyncSeq++;
      window.CDRoom3D.unmount();
      return;
    }
    const seq = ++room3dSyncSeq;
    let ret;
    try {
      ret = window.CDRoom3D.mount(stage, {
        location: loc,
        state: state,
        caseDef: CD,
        roles: panoRoleIds(),
        onHotspotTap: function (hotspotId) {
          if (seq !== room3dSyncSeq) return;
          if (isTimedOutNow()) return;
          openHotspot(hotspotId);
        },
        onPortalTap: function (portalId) {
          if (seq !== room3dSyncSeq) return;
          if (isTimedOutNow()) return;
          portalClick(portalId);
        },
        onFallback: function (reason) {
          if (seq !== room3dSyncSeq) return;
          handleRoom3dFallback(reason);
        }
      });
    } catch (e) {
      handleRoom3dFallback('init');
      return;
    }
    if (ret && typeof ret.then === 'function') {
      ret.then(function (ok) {
        if (ok) return;
        if (seq !== room3dSyncSeq) return;
        handleRoom3dFallback('init');
      }, function () {
        if (seq !== room3dSyncSeq) return;
        handleRoom3dFallback('init');
      });
    }
  }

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
    const caseId = CD ? CD.id : '';
    return location.origin + location.pathname
      + '?case=' + encodeURIComponent(caseId)
      + '&room=' + encodeURIComponent(code || '');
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

  function saveKeyFor(caseId) {
    return STORAGE_KEY + ':' + caseId;
  }

  function loadSaved() {
    if (!CD) return null;
    try {
      let raw = window.localStorage.getItem(saveKeyFor(CD.id));
      if (!raw) {
        const legacy = window.localStorage.getItem(STORAGE_KEY);
        if (legacy) {
          try {
            const parsed = JSON.parse(legacy);
            if (parsed && parsed.state && parsed.state.caseId === CD.id) raw = legacy;
          } catch (e) {}
        }
      }
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.state) return null;
      return G.normalizeState(parsed.state, CD);
    } catch (e) {
      return null;
    }
  }

  function save() {
    if (!state || !CD || isOnlineGame()) return;
    try {
      window.localStorage.setItem(saveKeyFor(CD.id), JSON.stringify({ savedAt: Date.now(), state: state }));
    } catch (e) { /* 存储不可用时静默继续 */ }
  }

  function clearSave() {
    if (!CD) return;
    try {
      window.localStorage.removeItem(saveKeyFor(CD.id));
      const legacy = window.localStorage.getItem(STORAGE_KEY);
      if (legacy) {
        try {
          const parsed = JSON.parse(legacy);
          if (!parsed || !parsed.state || parsed.state.caseId === CD.id) {
            window.localStorage.removeItem(STORAGE_KEY);
          }
        } catch (e) { window.localStorage.removeItem(STORAGE_KEY); }
      }
    } catch (e) {}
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
    clearLetterReadStore();
    resetLetterNotified(false);
    ui.letterNewIds = [];
    ui.screen = 'play';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.doorError = null;
    ui.lastAsked = null;
    ui.suspectId = availableSuspectId();
    save();
    preloadSceneImages();
    render();
    window.scrollTo(0, 0);
  }

  function continueSaved() {
    const saved = loadSaved();
    if (!saved) return;
    state = saved;
    resetLetterNotified(true);
    ui.letterNewIds = [];
    ui.screen = (state.phase === 'closed' && state.result) ? 'result' : 'play';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.doorError = null;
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

  function backToCases() {
    state = null;
    ui.screen = 'cases';
    ui.modal = null;
    ui.modalStack = [];
    document.body.classList.remove('modal-open');
    replaceQuery({});
    applyDocumentMeta();
    render();
    window.scrollTo(0, 0);
  }

  function pickCase(caseId) {
    if (!CASES[caseId]) return;
    state = null;
    ui.modal = null;
    ui.modalStack = [];
    document.body.classList.remove('modal-open');
    if (!setCase(caseId)) return;
    ui.screen = ONLINE_ONLY ? 'online-landing' : 'landing';
    applyDocumentMeta();
    render();
    window.scrollTo(0, 0);
  }

  function restartCase() {
    clearSave();
    state = G.createState(CD);
    clearLetterReadStore();
    resetLetterNotified(false);
    ui.letterNewIds = [];
    ui.screen = 'play';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.doorError = null;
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
    ui.doorError = null;
    renderModal(true);
  }

  function pushModal(m) {
    if (ui.modal) ui.modalStack.push(ui.modal);
    ui.modal = m;
    ui.puzzleError = null;
    ui.doorError = null;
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
    ui.doorError = null;
    renderModal();
  }

  /* ---------- 联机入口 / 等待室 ---------- */

  function renderOnlineLoading() {
    return '<div class="landing online-loading-page">'
      + '  <div class="landing-art" style="background-image:url(\'' + esc(CD.cover) + '\')">'
      + '    <div class="landing-art-bar"><span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>' + musicBtnHTML() + '</div>'
      + '  </div>'
      + '  <main class="landing-sheet">'
      + '    <p class="eyebrow">联机调查</p>'
      + '    <h1 class="landing-title">正在恢复房间…</h1>'
      + '    <p class="online-loading-hint">若长时间没有响应，请刷新页面重试。</p>'
      + '  </main>'
      + '</div>';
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
      + '      <button type="button" class="subpage-back" data-act="cases-home" aria-label="返回案卷选择">←</button>'
      + '      <span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>' + musicBtnHTML()
      + '    </div>'
      + '    <span class="landing-art-no">联机 · 案卷 ' + caseNo(CD) + '</span>'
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
      + '      <span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>' + musicBtnHTML()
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
      + '    <div class="landing-art-bar"><span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>' + musicBtnHTML() + '</div>'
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

  function renderCases() {
    const cards = caseList().map(function (c) {
      const players = c.players || { min: 1, max: 4 };
      const dur = c.durationMin || { min: 30, max: 60 };
      return '<a class="case-card" href="?case=' + encodeURIComponent(c.id) + '" data-act="pick-case" data-case="' + esc(c.id) + '">'
        + '<div class="case-card-art" style="background-image:url(\'' + esc(c.cover) + '\')">'
        + '  <span class="case-card-no">案卷 ' + caseNo(c) + '</span>'
        + (c.difficulty ? '  <span class="case-card-tag">' + esc(c.difficulty) + '</span>' : '')
        + '</div>'
        + '<div class="case-card-body">'
        + '  <h2 class="case-card-title">' + esc(c.title) + '</h2>'
        + '  <p class="case-card-sub">' + esc(c.subtitle || '') + (c.era ? ' · ' + esc(c.era) : '') + '</p>'
        + '  <p class="case-card-intro">' + esc(c.intro || '') + '</p>'
        + '  <div class="case-card-meta">'
        + '    <span>' + players.min + '~' + players.max + ' 人</span>'
        + '    <span>' + dur.min + '~' + dur.max + ' 分钟</span>'
        + '  </div>'
        + '  <span class="case-card-go">' + (ONLINE_ONLY ? '进入案卷 · 联机调查' : '进入案卷 · 开始调查') + ' →</span>'
        + '</div>'
        + '</a>';
    }).join('');
    return ''
      + '<div class="cases-page">'
      + '  <header class="cases-hero">'
      + '    <div class="cases-brand"><span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span></div>'
      + '    <p class="eyebrow">' + (ONLINE_ONLY ? '联机协作 · 案卷选择' : '合作探案 · 案卷选择') + '</p>'
      + '    <h1 class="cases-title">选择案卷</h1>'
      + '    <p class="cases-desc">每一卷都是一桩独立的密室谜案，选定案卷后即可进入调查。</p>'
      + '  </header>'
      + '  <main class="cases-flow">' + cards + '</main>'
      + '  <footer class="cases-foot">合议侦探 · @imStar100</footer>'
      + '</div>';
  }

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
      + '      <button type="button" class="subpage-back" data-act="cases-home" aria-label="返回案卷选择">←</button>'
      + '      <span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>' + musicBtnHTML()
      + '    </div>'
      + '    <span class="landing-art-no">案卷 ' + caseNo(CD) + '</span>'
      + '  </div>'
      + '  <main class="landing-sheet">'
      + '    <p class="eyebrow">本格推理 · 合作探案</p>'
      + '    <h1 class="landing-title">' + esc(CD.title) + '</h1>'
      + '    <p class="landing-sub"><span>' + esc(CD.subtitle) + '</span><i>' + esc(CD.era) + '</i></p>'
      + '    <div class="meta-chips">'
      + '      <span class="meta-chip">' + CD.players.min + '~' + CD.players.max + ' 人</span>'
      + '      <span class="meta-chip">' + CD.durationMin.min + '~' + CD.durationMin.max + ' 分钟</span>'
      + '      <span class="meta-chip">' + esc(CD.difficulty) + '</span>'
      + (isEscapeMode() ? '<span class="meta-chip">密室逃脱</span>' : '')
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
      + '    <p class="landing-foot">' + (isEscapeMode()
        ? (hasDeadline()
          ? '单人模式将持有全部四份身份简报与专属线索 · 证据全队共享 · 需在供氧耗尽前恢复通风，计时同时影响评级'
          : (isDoorNav()
            ? '单人模式将持有全部四份身份简报与专属线索 · 证据全队共享 · 走到门边逐间探索，计时仅影响评级'
            : '单人模式将持有全部四份身份简报与专属线索 · 证据全队共享 · 计时仅影响评级'))
        : '单人模式将持有全部四份身份简报与专属线索 · 证据全队共享 · 计时仅影响评级') + '</p>'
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

  function clockPillHTML() {
    if (!isEscapeMode() || !hasDeadline()) {
      const time = G.getClock(state);
      const timeGrade = G.timeGradeOf(state, CD);
      const pct = Math.min(100, Math.round(time / CD.clock.budget * 100));
      return '<div class="pill pill-clock band-' + timeGrade + '" title="调查用时 / 预算">'
        + '<span class="pill-main"><span class="pill-label">用时</span><b>' + time + '</b><i>/' + CD.clock.budget + ' 分钟</i></span>'
        + '<span class="pill-bar"><span style="width:' + pct + '%"></span></span>'
        + '</div>';
    }
    const v = oxygenView();
    return '<div class="pill pill-clock pill-oxygen ' + v.cls + '" title="' + esc(v.title) + '" aria-label="' + esc(v.title) + '">'
      + '<span class="pill-main">' + v.main + '</span>'
      + '<span class="pill-bar"><span style="width:' + v.pct + '%"></span></span>'
      + '</div>';
  }

  function itemConsumed(itemId) {
    if (!state || !state.doors || !Array.isArray(CD.doors)) return false;
    return CD.doors.some(function (door) {
      const ds = state.doors[door.id];
      if (!ds || !ds.steps) return false;
      return (door.steps || []).some(function (step) {
        return step && step.consume === true && step.item === itemId && !!ds.steps[step.flag];
      });
    });
  }

  function itemBarHTML() {
    const items = escapeItems();
    if (!items.length) return '';
    const ownedCount = items.filter(function (it) { return G.hasItem(state, it.id); }).length;
    const slots = items.map(function (it) {
      const owned = G.hasItem(state, it.id);
      const consumed = !owned && itemConsumed(it.id);
      const label = owned ? '已持有' : (consumed ? '已使用' : '未获得');
      const cls = owned ? ' is-owned' : (consumed ? ' is-used' : '');
      return '<button type="button" class="item-slot' + cls + '" data-act="open-item" data-item="' + esc(it.id) + '" aria-label="' + esc(it.name + '（' + label + '）') + '">'
        + '<span class="item-slot-ico">' + esc(it.icon || '◆') + '</span>'
        + '<span class="item-slot-name">' + esc(it.name) + '</span>'
        + '<span class="item-slot-state">' + label + '</span>'
        + '</button>';
    }).join('');
    return '<section class="item-bar" data-item-bar aria-label="道具栏">'
      + '<div class="item-bar-head"><span>道具</span><small>' + ownedCount + ' / ' + items.length + '</small></div>'
      + '<div class="item-bar-list">' + slots + '</div>'
      + '</section>';
  }

  function portalOf(id) {
    const loc = locationOf(state.location);
    return loc && (loc.portals || []).find(function (p) { return p.id === id; }) || null;
  }
  function portalDoorStatus(p) {
    if (!p) return { open: false, locked: true };
    const door = p.doorId ? doorOf(p.doorId) : null;
    const doorStatus = door ? G.doorStatus(state, CD, door.id) : { open: true };
    const roomLock = roomLockFor(p.to);
    return { open: !!doorStatus.open, door: door, roomLock: roomLock, locked: !doorStatus.open || !!roomLock };
  }
  function portalHTML(p) {
    const st = portalDoorStatus(p);
    return '<button type="button" class="hotspot portal-spot' + (st.locked ? ' is-locked' : '') + '"'
      + ' style="left:' + (p.x * 100).toFixed(2) + '%;top:' + (p.y * 100).toFixed(2) + '%"'
      + ' data-act="portal" data-portal="' + esc(p.id) + '"'
      + ' aria-label="' + esc(p.name + (st.locked ? '（尚未解锁）' : '（前往）')) + '"'
      + ' title="' + esc(p.name) + '">'
      + '<span class="hotspot-ring"></span>'
      + '<span class="hotspot-core">' + (st.locked ? '锁' : '往') + '</span>'
      + '<span class="hotspot-label">' + esc(p.name) + '</span>'
      + '</button>';
  }

  function locTabHTML(l) {
    const info = locTabInfo(l);
    return '<button type="button" class="loc-tab' + (info.active ? ' active' : '') + (info.locked ? ' is-locked' : '') + (info.roomLock ? ' is-room-locked' : '') + '" data-act="move" data-location="' + esc(l.id) + '"'
      + (info.roomLock ? ' data-room-locked="1"' : '')
      + (info.locked ? ' aria-label="' + esc(l.name + '（' + info.label + '）') + '"' : '') + '>'
      + '<span class="loc-tab-name">' + (info.locked ? '<i class="loc-lock" aria-hidden="true">锁</i>' : '') + esc(l.name) + '</span>'
      + '<span class="loc-tab-meta">' + esc(info.meta) + '</span>'
      + '</button>';
  }

  function timeoutLayerHTML() {
    if (!isEscapeMode() || !hasDeadline()) return '';
    const show = isTimedOutNow();
    return '<div class="timeout-layer"' + (show ? '' : ' hidden') + ' data-timeout-layer role="alertdialog" aria-modal="true" aria-labelledby="timeoutTitle">'
      + '<div class="timeout-card">'
      + '  <p class="timeout-kicker">逃生失败 · 供氧耗尽</p>'
      + '  <h2 id="timeoutTitle">供氧耗尽</h2>'
      + '  <p class="timeout-desc">储备氧气已经见底，零号避难所陷入沉寂。调查被迫中止，但真相仍可回看。</p>'
      + '  <div class="timeout-actions">'
      + '    <button type="button" class="btn btn-primary btn-block" data-act="timeout-truth">查看真相</button>'
      + '    <button type="button" class="btn btn-ghost btn-block" data-act="timeout-restart">重新调查</button>'
      + '  </div>'
      + '</div>'
      + '</div>';
  }

  function renderPlay() {
    const loc = locationOf(state.location);
    const useRoom3d = canUseRoom3d();
    const usePano = !useRoom3d && canUsePano();
    const visHotspots = visibleHotspotsIn(loc);
    const searchedInLoc = visHotspots.filter(function (h) { return !!state.searched[h.id]; }).length;
    const locTabs = isDoorNav() ? '' : CD.locations.map(locTabHTML).join('');
    const hotspots = (usePano || useRoom3d) ? '' : visHotspots.map(function (h) {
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
    }).join('') + ((usePano || useRoom3d) ? '' : (loc.portals || []).map(portalHTML).join(''));
    const tipLines = [];
    if (useRoom3d) tipLines.push('靠近可调查物时显示光标');
    else if (usePano) tipLines.push('拖动画面环顾四周，点击房间内的引导点走近');
    tipLines.push('轻点画面中的圆形检查点搜查');
    tipLines.push('方框内的「警 / 医 / 鉴 / 访」需对应身份' + (isOnlineGame() ? '（可请队友代查）' : '（单人模式全身份可用）'));
    if (isOnlineGame()) tipLines.push('切换地点需发起提议并由全员确认');
    if (isDoorNav()) tipLines.push('房间之间需走到门边点击「前往」切换');
    if (hasRoomFlow()) tipLines.push('地点按顺序解锁，完成当前谜题并打开下一扇门后开放');
    tipLines.push(noInterrogation()
      ? '搜查 -' + CD.clock.costs.search + ' 分钟 / 首次前往新地点 -' + CD.clock.costs.move + ' 分钟'
      : '搜查 -' + CD.clock.costs.search + ' 分钟 / 问话 -' + CD.clock.costs.question + ' 分钟 / 首次前往新地点 -' + CD.clock.costs.move + ' 分钟');
    if (lettersEnabled()) tipLines.push('推进解谜后，新密信与老房间的新线索会自动出现');
    if (isEscapeMode()) {
      tipLines.push('点击门或门禁面板使用道具与权限码');
      if (hasDeadline()) tipLines.push('恢复供氧前供氧归零即失败');
    }
    const tipCollapsed = !!ui.sceneTipCollapsed;
    const sceneTip = '<div class="scene-tip' + (tipCollapsed ? ' is-collapsed' : '') + '">'
      + '<button type="button" class="scene-tip-toggle" data-act="toggle-scene-tip" aria-expanded="' + (tipCollapsed ? 'false' : 'true') + '" aria-controls="sceneTipBody">'
      + '<span class="scene-tip-toggle-title">现场提示</span>'
      + '<span class="scene-tip-toggle-action"><span class="scene-tip-toggle-label">' + (tipCollapsed ? '展开' : '收起') + '</span><span class="scene-tip-caret" aria-hidden="true"></span></span>'
      + '</button>'
      + '<div class="scene-tip-body" id="sceneTipBody"' + (tipCollapsed ? ' hidden' : '') + '>'
      + tipLines.map(function (line) {
        return '<span class="scene-tip-line">' + esc(line) + '</span>';
      }).join('')
      + '</div></div>';
    const sceneFrame = useRoom3d
      ? '<div class="scene-frame room3d-frame">'
        + '<div class="room3d-stage" data-room3d-mount></div>'
        + '<span class="loc-progress">已查 ' + searchedInLoc + '/' + visHotspots.length + '</span>'
        + '</div>'
      : usePano
      ? '<div class="scene-frame pano-frame">'
        + '<div class="pano-stage" data-pano-mount></div>'
        + '<span class="loc-progress">已查 ' + searchedInLoc + '/' + visHotspots.length + '</span>'
        + '</div>'
      : '<div class="scene-frame">'
        + '<img class="scene-img" src="' + esc(loc.image) + '" alt="' + esc(loc.name) + '" draggable="false">'
        + '<span class="loc-progress">已查 ' + searchedInLoc + '/' + visHotspots.length + '</span>'
        + hotspots
        + '</div>';

    return ''
      + '<div class="play">'
      + '  <header class="topbar">'
      + '    <div class="topbar-inner">'
      + '      <div class="case-id">'
      + '        <span class="case-seal">案</span>'
      + '        <div class="case-id-text"><strong>' + esc(CD.title) + '</strong><small>' + esc(CD.subtitle) + '</small></div>'
      + '      </div>'
      + '      <div class="stat-pills">'
      + '        ' + clockPillHTML()
      + '        <button type="button" class="pill pill-btn" data-act="open-board" title="查看证据板" aria-label="查看证据板">'
      + '          <span class="pill-label">证物</span><b>' + foundEvCount() + '</b><i>/' + CD.evidences.length + '</i>'
      + '        </button>'
      + '        <button type="button" class="icon-btn top-word" data-act="open-roles" aria-label="案卷与身份" title="案卷与身份">案卷</button>'
      + '        <button type="button" class="icon-btn top-word" data-act="open-help" aria-label="玩法说明" title="玩法说明">？</button>'
      + '        ' + musicBtnHTML('music-btn-top')
      + '      </div>'
      + '    </div>'
      + '  </header>'
      + onlineStripHTML()
      + '  <main class="scene-wrap">'
      + (isDoorNav() ? '' : '    <nav class="loc-tabs" aria-label="调查地点">' + locTabs + '</nav>')
      + '    <div class="proposal-slot" data-proposal-bar>' + proposalBarHTML() + '</div>'
      + '    <section class="scene-card">'
      + sceneFrame
      + '      <div class="scene-info">'
      + '        <div class="scene-caption">'
      + '          <span class="loc-sub">' + esc(loc.subtitle) + '</span>'
      + '          <h2>' + esc(loc.name) + '</h2>'
      + '        </div>'
      + '        <p class="scene-desc">' + esc(loc.desc) + '</p>'
      + sceneViewRowHTML()
      + '        ' + sceneTip
      + '      </div>'
      + '    </section>'
      + itemBarHTML()
      + '  </main>'
      + '  <nav class="bottom-nav" aria-label="主导航">'
      + '    <button type="button" class="nav-btn active" data-act="open-scene"><span class="nav-ico">' + ico('search') + '</span><span>现场</span></button>'
      + '    <button type="button" class="nav-btn" data-act="open-board"><span class="nav-ico">' + ico('board') + '</span><span>证据板</span>' + (foundEvCount() ? '<em>' + foundEvCount() + '</em>' : '') + '</button>'
      + (lettersEnabled()
        ? '    <button type="button" class="nav-btn" data-act="open-letters"><span class="nav-ico">' + ico('chat') + '</span><span>密信</span><em class="letter-dot" data-letter-dot' + (unreadLetters().length ? '' : ' hidden') + '>' + (unreadLetters().length || '') + '</em></button>'
        : (noInterrogation() ? '' : '    <button type="button" class="nav-btn" data-act="open-interrogation"><span class="nav-ico">' + ico('chat') + '</span><span>问话</span></button>'))
      + '    <button type="button" class="nav-btn nav-cta" data-act="open-report"><span class="nav-ico">' + ico('report') + '</span><span>结案</span></button>'
      + '  </nav>'
      + timeoutLayerHTML()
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
    if (m.type === 'door') return doorModalHTML(m);
    if (m.type === 'item') return itemModalHTML(m);
    if (m.type === 'letters') return lettersModalHTML();
    if (m.type === 'truth') return truthModalHTML();
    return '';
  }

  function helpModalHTML() {
    const on = isOnlineGame();
    const escape = isEscapeMode();
    const doorNav = isDoorNav();
    const deadline = hasDeadline();
    const letters = lettersEnabled();
    const blocks = [];
    let no = 0;
    function block(title, text) {
      no++;
      return '<div class="help-block"><h3><span class="help-no">' + String(no < 10 ? '0' + no : no) + '</span>' + title + '</h3><p>' + text + '</p></div>';
    }
    blocks.push(block('调查阶段',
      '共有 ' + CD.locations.length + ' 个可调查地点。点击场景中的检查点搜查线索，每次搜查消耗 ' + CD.clock.costs.search + ' 分钟；首次前往新地点消耗 ' + CD.clock.costs.move + ' 分钟，之后往返免费。'
      + (doorNav ? ' 本卷所有房间切换都必须走到门边点击「前往」；当前谜题未解开前，下一扇门保持锁定，无法提前进入。' : '')
      + (hasRoomFlow() ? ' 本卷地点需按顺序解锁：先在当前可去地点完成指定前置调查，才会开放下一处；全部地点依次解锁后可自由往返。' : '')
      + (escape
        ? (deadline
          ? ' 本卷为密室逃脱模式：顶部显示供氧剩余时间，恢复供氧前归零会立即失败并禁止继续调查；未恢复供氧也无法提交结案。'
          : ' 本卷为密室逃脱模式：通过搜查场景、破解机关与门禁逐间推进；调查计时只影响最终评级，不会强制中断游戏。')
        : '调查计时只影响最终评级，不会强制中断游戏。')
      + (on ? ' 联机模式下不能独自切换地点：任一成员发起前往后，需要所有在线成员确认，全队才会一起进入新地点。' : '')));
    blocks.push(block('四种身份',
      '调查组分为警探、法医、鉴证、走访四个身份，部分检查点与话题需要对应身份。'
      + (on
        ? ' 联机时按人数分配：1 人持有全部身份；2 人为「警探+法医 / 鉴证+走访」；3 人为「警探 / 法医+走访 / 鉴证」；4 人各持一份。有队友离席时，其身份自动由其余成员接管。'
        : ' 单人模式下你同时持有全部四份身份，不会错过任何线索。')));
    blocks.push(block('证物与推理',
      '找到的证物自动进入证据板，全队共享' + (on ? '，队友新发现的证物、问话与推理会实时同步并出现在「动态」中' : '') + '。证据板中的「推理配对」允许你任选两条证物尝试关联，配对成立会记录为推理链，不消耗调查时间。'));
    if (letters) {
      blocks.push(block('密信与动态线索',
        '随着解谜推进，「密信」栏目会收到新的指引并亮起小红点，点击即可查看下一步方向。已解锁的密信会一直保留；旧房间也可能因为机关变化而出现新的可调查之处，届时会重新出现在场景中，记得回头看看。'));
    }
    if (!noInterrogation()) {
      blocks.push(block('问话',
        '选择嫌疑人查看其背景与口供，再选择话题询问，每次询问消耗 ' + CD.clock.costs.question + ' 分钟。部分话题需要先获得指定证物才会解锁；部分嫌疑人需完成前置调查后才会开放问话；已问过的话题可以免费回看。'));
    }
    if (escape) {
      blocks.push(block('道具与门禁',
        '场景底部常驻道具栏，未获得的道具置灰；点击道具可查看获取来源。点击门或门禁面板，按提示使用道具并输入权限码；解锁后点击「前往」即可进入下一间；部分检查点需要持有指定道具才能搜查。'
        + (deadline ? '恢复供氧后倒计时压力解除。' : '')));
      blocks.push(block('结案与评分',
        '完成逃生目标后填写 ' + CD.solution.questions.length + ' 道结案题并提交。评分由结案题（' + CD.scoring.questionScore + ' 分）、调查用时（' + CD.scoring.timeScore + ' 分）和关键证据（' + CD.scoring.evidenceScore + ' 分）组成。评级：'
        + CD.scoring.gradeBands.map(function (b) { return esc(b.grade) + ' ≥ ' + b.min; }).join(' / ')
        + ' 分。' + (on ? '结案表草稿全员共享，任一人提交后全队一起进入复盘。' : '') + ''));
      blocks.push(block('视角说明',
        '默认以 3D 房间第一人称呈现场景，仅显示场景与检查点，不渲染自己与队友的实体；相机位置与朝向属于本地状态，不会与他人同步。若设备不支持 3D，将自动改用 360° 全景或 2D 场景图；2D 模式下使用固定的场景热点完成同样的调查。'));
    } else {
      blocks.push(block('结案与评分',
        '调查完成后填写 ' + CD.solution.questions.length + ' 道结案题并提交。评分由结案题（' + CD.scoring.questionScore + ' 分）、调查用时（' + CD.scoring.timeScore + ' 分）和关键证据（' + CD.scoring.evidenceScore + ' 分）组成。评级：'
        + CD.scoring.gradeBands.map(function (b) { return esc(b.grade) + ' ≥ ' + b.min; }).join(' / ')
        + ' 分。' + (on ? '结案表草稿全员共享，任一人提交后全队一起进入复盘。' : '') + ''));
    }
    return sheetHeader('玩法说明', on ? '合议侦探 · 联机调查模式' : '合议侦探 · 单人调查模式')
      + '<div class="sheet-body">'
      + blocks.join('')
      + '  <button type="button" class="btn btn-primary btn-block" data-act="close-modal">明白了</button>'
      + '</div>';
  }

  function noteUnlocked(unlock) {
    const keys = Array.isArray(unlock) ? unlock : [unlock];
    return keys.length > 0 && keys.every(function (key) {
      return G.conditionMet(state || {}, key);
    });
  }

  function rolesModalHTML() {
    const v = CD.victim;
    const on = isOnlineGame();
    const roles = on ? CD.roles.filter(function (r) { return hasRole(r.id); }) : CD.roles;
    const roleCards = roles.map(function (r) {
      const notes = r.privateNotes.filter(function (n) { return noteUnlocked(n.unlock); }).map(function (n) {
        return '<li>' + esc(n.text) + '</li>';
      }).join('');
      return '<article class="role-card" data-role="' + esc(r.id) + '">'
        + '<div class="role-card-head"><span class="role-ico">' + roleMark(r.id) + '</span><div><h3>' + esc(r.name) + '</h3><p>' + esc(r.tagline) + '</p></div></div>'
        + '<p class="role-brief">' + esc(r.briefing) + '</p>'
        + '<div class="note-box' + (notes ? '' : ' is-empty') + '"><b>随身笔记</b>'
        + (notes ? '<ul>' + notes + '</ul>' : '<p class="note-empty">尚无记录，调查中获得对应线索后会自动记下。</p>')
        + '</div>'
        + '</article>';
    }).join('');
    const suspects = CD.suspects || [];
    const suspectCards = suspects.map(function (s) {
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
      + '    <div><span class="type-badge type-autopsy">' + esc(v.label || '死者') + '</span><h3>' + esc(v.name) + (v.age ? ' <small>' + v.age + ' 岁</small>' : '') + '</h3>'
      + '    <p class="muted">' + esc(v.role) + '</p><p>' + esc(v.summary) + '</p></div>'
      + '  </section>'
      + '  <h3 class="sub-title">调查组身份</h3>'
      + '  <div class="role-list">' + roleCards + '</div>'
      + (suspects.length ? '  <h3 class="sub-title">嫌疑人档案</h3>\n      <div class="dossier-list">' + suspectCards + '</div>' : '')
      + '</div>';
  }

  function hotspotModalHTML(m) {
    const loc = locationOf(state.location);
    const h = loc ? loc.hotspots.find(function (x) { return x.id === m.hotspotId; }) : null;
    if (!loc || !h) return sheetHeader('搜查', '') + '<div class="sheet-body"><p class="muted">检查点不存在。</p></div>';
    if (G.hotspotVisible && !G.hotspotVisible(state, CD, h)) {
      return sheetHeader('搜查 · ' + h.name, loc.name) + '<div class="sheet-body"><p class="muted">此处暂时没有可调查的内容。</p></div>';
    }
    const searched = !!state.searched[h.id];
    const role = h.role ? roleOf(h.role) : null;
    const req = h.requiresItem ? itemOf(h.requiresItem) : null;
    const hasReq = !req || G.hasItem(state, h.requiresItem);
    const door = doorForHotspot(loc, h);
    const evId = h.evidence || (h.puzzle ? h.puzzle.reward : null);
    const ev = evId ? evidenceOf(evId) : null;
    let body = '';

    if (!searched && req && !hasReq) {
      body = '<div class="requires-box missing">'
        + '<span class="requires-ico">' + esc(req.icon || '◆') + '</span>'
        + '<div><b>需要道具：' + esc(req.name) + '</b>'
        + '<p>' + esc(h.lockedText || '缺少所需道具，暂时无法搜查这里。') + '</p></div>'
        + '</div>'
        + '<div class="modal-actions">'
        + '  <button type="button" class="btn btn-ghost btn-block" data-act="open-item" data-item="' + esc(req.id) + '">查看道具详情</button>'
        + '  <button type="button" class="btn btn-text btn-block" data-act="close-modal">先去寻找</button>'
        + '</div>';
    } else if (!searched && h.puzzle) {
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
      const reqNote = req
        ? '<div class="requires-box owned"><span class="requires-ico">' + esc(req.icon || '◆') + '</span><div><b>已持有：' + esc(req.name) + '</b><p>搜查时将自动使用该道具。</p></div></div>'
        : '';
      body = reqNote
        + (role ? '<div class="role-required' + (canSearch ? '' : ' blocked') + '"><span class="role-mark">' + roleMark(role.id) + '</span> ' + roleText + '</div>' : '')
        + '<p class="hs-text muted">' + (canSearch ? '这里似乎还藏着线索，仔细搜查一番吧。' : '你当前没有对应身份，可以请队友前来搜查。') + '</p>'
        + (canSearch
          ? '<button type="button" class="btn btn-primary btn-block" data-act="do-search" data-hotspot="' + h.id + '">开始搜查（耗时 ' + CD.clock.costs.search + ' 分钟）</button>'
          : '<p class="muted small role-wait-hint">队友搜查后，这里的线索会自动同步到你的证据板。</p>');
    } else {
      body = '<p class="hs-text">' + esc(h.text) + '</p>'
        + (req ? '<p class="hs-used">已使用道具：' + esc(req.name) + '</p>' : '')
        + (ev ? evidenceInlineHTML(ev) : '<p class="muted">这里没有发现可记录的证物。</p>');
    }
    if (door) {
      body = '<div class="door-entry"><button type="button" class="btn btn-ghost btn-block" data-act="open-door" data-door="' + esc(door.id) + '">打开门禁面板 · ' + esc(door.name) + '</button></div>' + body;
    }
    return sheetHeader('搜查 · ' + h.name, loc.name + ' · ' + loc.subtitle)
      + '<div class="sheet-body">' + body + '</div>';
  }

  function doorModalHTML(m) {
    const door = doorOf(m.doorId);
    if (!door) return sheetHeader('门禁面板', '') + '<div class="sheet-body"><p class="muted">门禁不存在。</p></div>';
    const status = G.doorStatus(state, CD, door.id);
    const ds = (state.doors && state.doors[door.id]) || {};
    const c = door.connects || {};
    const targetId = state.location === c.from ? c.to : c.from;
    const target = locationOf(targetId);
    const steps = door.steps || [];
    const currentStep = status.nextStep;
    const stepRows = steps.map(function (step, idx) {
      const item = step.type === 'useItem' ? itemOf(step.item) : null;
      const itemName = item ? item.name : step.item;
      let key = 'locked';
      let detail = '';
      let action = '';
      if (step.type === 'useItem') {
        const done = !!(ds.steps && ds.steps[step.flag]);
        if (done) {
          key = 'done';
          detail = '<p class="door-step-done">已使用【' + esc(itemName) + '】</p>';
        } else if (currentStep && currentStep.flag === step.flag) {
          key = 'current';
          detail = '<p class="door-step-text">' + esc(step.text || door.lockedText || '') + '</p>';
          if (G.hasItem(state, step.item)) {
            action = '<button type="button" class="btn btn-primary btn-small btn-block" data-act="door-use-item" data-door="' + esc(door.id) + '" data-item="' + esc(step.item) + '">使用【' + esc(itemName) + '】</button>';
          } else {
            action = '<p class="door-missing">缺少【' + esc(itemName) + '】</p>'
              + '<button type="button" class="btn btn-small btn-ghost" data-act="open-item" data-item="' + esc(step.item) + '">查看道具线索</button>';
          }
        } else {
          detail = '<p class="door-step-locked">完成前序步骤后启用</p>';
        }
      } else if (step.type === 'code') {
        if (ds.open || status.open) {
          key = 'done';
          detail = '<p class="door-step-done">权限码正确，门禁已打开</p>';
        } else if (currentStep && currentStep.flag === step.flag) {
          key = 'current';
          const len = step.length || 4;
          detail = '<p class="door-step-text">' + esc(step.text || door.lockedText || '') + '</p>'
            + '<form class="puzzle-form door-code-form" data-form="door-code" data-door="' + esc(door.id) + '" autocomplete="off">'
            + '  <label for="doorCode">输入 ' + len + ' 位权限码</label>'
            + '  <div class="puzzle-row">'
            + '    <input id="doorCode" name="code" inputmode="numeric" maxlength="' + len + '" placeholder="' + '•'.repeat(len) + '" aria-label="数字权限码">'
            + '    <button type="submit" class="btn btn-primary">解锁</button>'
            + '  </div>'
            + '  <p class="puzzle-hint">提示：' + esc(step.hint || '') + ' · 输错消耗 ' + CD.clock.costs.wrongCode + ' 分钟</p>'
            + (ui.doorError ? '<p class="form-error" role="alert">' + esc(ui.doorError) + '</p>' : '')
            + '</form>';
        } else {
          detail = '<p class="door-step-locked">完成前序步骤后启用权限码输入</p>';
        }
      }
      const label = step.type === 'useItem' ? '使用道具' : '输入权限码';
      return '<li class="door-step ' + key + '" data-door-step="' + esc(step.flag || idx) + '">'
        + '<span class="door-step-no">' + (key === 'done' ? '✓' : (idx + 1)) + '</span>'
        + '<div class="door-step-body">'
        + '  <div class="door-step-head"><b>' + label + '</b><span class="door-step-tag">' + (key === 'done' ? '已完成' : (key === 'current' ? '当前步骤' : '未开始')) + '</span></div>'
        + (step.type === 'useItem' && key !== 'done' && !(currentStep && currentStep.flag === step.flag) && step.text ? '<p class="door-step-text">' + esc(step.text) + '</p>' : '')
        + detail + action
        + '</div>'
        + '</li>';
    }).join('');
    const banner = status.open
      ? '<div class="door-banner open">✓ 门禁已解锁' + (target ? ' · 可前往「' + esc(target.name) + '」' : '') + '</div>'
      : '<div class="door-banner locked"><b>门禁锁定</b><span>' + esc(door.lockedText || '请按步骤解锁门禁。') + '</span>'
        + (status.failures ? '<small>已输错 ' + status.failures + ' 次</small>' : '') + '</div>';
    const moveBtn = status.open && target
      ? '<button type="button" class="btn btn-primary btn-block" data-act="move" data-location="' + esc(target.id) + '">前往「' + esc(target.name) + '」</button>'
      : '';
    return sheetHeader(door.name, '门禁面板 · 按步骤解锁')
      + '<div class="sheet-body door-sheet">'
      + banner
      + '<ol class="door-steps">' + stepRows + '</ol>'
      + '<div class="modal-actions">' + moveBtn
      + '  <button type="button" class="btn btn-text btn-block" data-act="close-modal">关闭</button>'
      + '</div>'
      + '</div>';
  }

  function itemModalHTML(m) {
    const it = itemOf(m.itemId);
    if (!it) return sheetHeader('道具', '') + '<div class="sheet-body"><p class="muted">道具不存在。</p></div>';
    const owned = G.hasItem(state, it.id);
    const consumed = !owned && itemConsumed(it.id);
    const label = owned ? '已持有' : (consumed ? '已使用' : '未获得');
    const rec = (state.inventory && state.inventory[it.id]) || null;
    const src = itemSourceInfo(it.id);
    const img = it.image
      ? '<div class="item-detail-img"><img src="' + esc(it.image) + '" alt="' + esc(it.name) + '" loading="lazy"></div>'
      : '<div class="item-detail-ico">' + esc(it.icon || '◆') + '</div>';
    return sheetHeader('道具 · ' + it.name, owned ? '已持有' : (consumed ? '已使用' : '尚未获得'))
      + '<div class="sheet-body item-detail">'
      + img
      + '<div class="item-detail-head"><span class="item-detail-badge' + (owned ? ' owned' : (consumed ? ' used' : '')) + '">' + label + '</span>'
      + (rec && rec.t != null ? '<small>第 ' + rec.t + ' 分钟取得</small>' : '') + '</div>'
      + '<h3 class="item-detail-name">' + esc(it.icon || '◆') + ' ' + esc(it.name) + '</h3>'
      + '<p class="ev-summary">' + esc(it.desc || '') + '</p>'
      + '<div class="item-detail-meta"><b>获取来源</b><p>' + esc(src ? src.text : '尚未发现') + '</p></div>'
      + '<button type="button" class="btn btn-ghost btn-block" data-act="close-modal">关闭</button>'
      + '</div>';
  }

  function truthModalHTML() {
    const timeline = (CD.timeline || []).map(function (t) {
      return '<li><span class="tl-time">' + esc(t.time) + '</span><span class="tl-text">' + esc(t.text) + '</span></li>';
    }).join('');
    return sheetHeader('真相 · 供氧耗尽', CD.title + ' · 完整真相')
      + '<div class="sheet-body">'
      + '  <div class="door-banner locked"><b>逃生失败</b><span>供氧耗尽前未能关闭 B2 通风旁路。以下为本卷完整真相。</span></div>'
      + '  <p class="truth-text">' + esc(CD.solution.truthSummary) + '</p>'
      + '  <h3 class="sub-title">完整时间线</h3>'
      + '  <ol class="timeline">' + timeline + '</ol>'
      + '  <div class="modal-actions">'
      + '    <button type="button" class="btn btn-primary btn-block" data-act="timeout-restart">重新调查</button>'
      + '    <button type="button" class="btn btn-text btn-block" data-act="close-modal">关闭</button>'
      + '  </div>'
      + '</div>';
  }

  function lettersModalHTML() {
    const letters = visibleLettersNow().slice().reverse();
    const newIds = ui.letterNewIds || [];
    const cards = letters.map(function (l, idx) {
      const isNew = newIds.indexOf(l.id) >= 0;
      return '<article class="letter-card' + (isNew ? ' is-new' : '') + (idx === 0 ? ' is-latest' : '') + '" data-letter="' + esc(l.id) + '">'
        + '<div class="letter-head">'
        + '<span class="letter-seal">密</span>'
        + '<div class="letter-head-text"><h3>' + esc(l.title) + '</h3><small>' + esc(l.from || '') + '</small></div>'
        + '<span class="letter-tag' + (isNew ? ' new' : '') + '">' + (isNew ? '新' : (idx === 0 ? '最新' : '已读')) + '</span>'
        + '</div>'
        + '<p class="letter-text">' + esc(l.text).replace(/\n/g, '<br>') + '</p>'
        + '</article>';
    }).join('');
    return sheetHeader('密信', '随调查推进收到的指引 · 共 ' + letters.length + ' 封')
      + '<div class="sheet-body">'
      + (cards || '<div class="empty-state"><span class="empty-mark">信</span><p>暂时还没有收到密信。</p></div>')
      + '  <button type="button" class="btn btn-primary btn-block" data-act="close-modal">收起密信</button>'
      + '</div>';
  }

  function openLettersModal() {
    if (!lettersEnabled()) {
      if (!noInterrogation()) {
        ui.suspectId = resolveSuspectId(ui.suspectId);
        ui.lastAsked = null;
        openModal({ type: 'interrogation' });
      }
      return;
    }
    const unread = unreadLetters().map(function (l) { return l.id; });
    const read = letterReadStore();
    visibleLettersNow().forEach(function (l) { read[l.id] = true; });
    saveLetterReadStore(read);
    ui.letterNewIds = unread;
    openModal({ type: 'letters' });
    updateLetterDot();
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

  function suspectStripHTML(sid) {
    return CD.suspects.map(function (x) {
      const lock = suspectLockFor(x.id);
      const cls = 'suspect-chip' + (x.id === sid ? ' active' : '') + (lock ? ' is-locked' : '');
      const label = lock ? lock.message : ('询问 ' + x.name);
      return '<button type="button" class="' + cls + '" data-act="pick-suspect" data-suspect="' + x.id + '"'
        + (lock ? ' data-locked="1"' : '')
        + ' aria-label="' + esc(label) + '" title="' + esc(label) + '">'
        + '<img src="' + esc(x.portrait) + '" alt="' + esc(x.name) + '" loading="lazy">'
        + (lock ? '<i class="suspect-lock" aria-hidden="true">' + ico('lock') + '</i>' : '')
        + '<span>' + esc(x.name) + '</span>'
        + '</button>';
    }).join('');
  }

  function interrogationModalHTML() {
    const sid = resolveSuspectId(ui.suspectId);
    const s = suspectOf(sid) || CD.suspects[0];
    return sheetHeader('问话', '选择嫌疑人并询问；已问过的话题可免费回看')
      + '<div class="sheet-body">'
      + '  <div class="suspect-strip">' + suspectStripHTML(s.id) + '</div>'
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

    const missingFlags = missingRequireFlags();
    const reqText = (CD.solution && CD.solution.requireFlagsText) || ('请先' + missingFlags.map(flagLabel).join('、'));
    const prereq = missingFlags.length
      ? '<p class="report-prereq" role="status">尚未完成目标：' + esc(reqText) + '，再提交结案。</p>'
      : '';
    return sheetHeader('结案表', '完成全部 ' + qs.length + ' 题后提交，提交即进入复盘')
      + '<div class="sheet-body">'
      + '  <p class="report-note">根据已掌握的证物与推理填写结案表。已答 <span id="reportCount">' + answered + '/' + qs.length + '</span> 题，提交后无法再修改。</p>'
      + prereq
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
      + '    ' + musicBtnHTML('music-btn-top')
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

  function syncTimeoutLayer() {
    const layer = app.querySelector('[data-timeout-layer]');
    if (!layer) return false;
    const out = isTimedOutNow();
    layer.hidden = !out;
    if (out && ui.modal && ui.modal.type !== 'truth') {
      ui.modal = null;
      ui.modalStack = [];
      ui.puzzleError = null;
      ui.doorError = null;
      ui.reportError = null;
      document.body.classList.remove('modal-open');
      renderModal();
    }
    return out;
  }

  function updateHud() {
    if (!state || ui.screen !== 'play') return;
    const clock = app.querySelector('.pill-clock');
    if (clock && isEscapeMode() && hasDeadline()) {
      const v = oxygenView();
      clock.className = 'pill pill-clock pill-oxygen ' + v.cls;
      clock.title = v.title;
      clock.setAttribute('aria-label', v.title);
      const main = clock.querySelector('.pill-main');
      if (main) main.innerHTML = v.main;
      const barO = clock.querySelector('.pill-bar > span');
      if (barO) barO.style.width = v.pct + '%';
    } else if (clock) {
      const time = G.getClock(state);
      const timeGrade = G.timeGradeOf(state, CD);
      const pct = Math.min(100, Math.round(time / CD.clock.budget * 100));
      clock.className = 'pill pill-clock band-' + timeGrade;
      const b = clock.querySelector('.pill-main b');
      if (b) b.textContent = time;
      const bar = clock.querySelector('.pill-bar > span');
      if (bar) bar.style.width = pct + '%';
    }
    const itemBar = app.querySelector('[data-item-bar]');
    if (itemBar) itemBar.outerHTML = itemBarHTML();
    syncTimeoutLayer();
    updateLetterDot();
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
    const sid = resolveSuspectId(ui.suspectId);
    ui.suspectId = sid;
    const root = document.getElementById('modal-root');
    const strip = root && root.querySelector('.suspect-strip');
    if (strip) strip.innerHTML = suspectStripHTML(sid);
    const main = root && root.querySelector('.suspect-main');
    if (main) main.outerHTML = suspectMainHTML(suspectOf(sid));
    const list = root && root.querySelector('.q-list');
    if (list) list.innerHTML = questionItemsHTML(sid);
    updateHud();
    if (focusId) {
      const el = document.querySelector('[data-question-item="' + focusId + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }
  }

  function selectSuspect(sid) {
    const s = suspectOf(sid);
    if (!s) return;
    const lock = suspectLockFor(sid);
    if (lock) {
      showToast(lock.message);
      return;
    }
    ui.suspectId = sid;
    ui.lastAsked = null;
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.querySelectorAll('.suspect-chip').forEach(function (chip) {
      chip.classList.toggle('active', chip.getAttribute('data-suspect') === sid);
    });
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
    if (state && ui.screen === 'play' && isEscapeMode() && isTimedOutNow()) {
      ui.modal = null;
      ui.modalStack = [];
      ui.puzzleError = null;
      ui.doorError = null;
      ui.reportError = null;
      document.body.classList.remove('modal-open');
    }
    if (ui.screen === 'cases' || !CD) {
      app.innerHTML = renderCases();
    } else if (ONLINE_ONLY && (ui.screen === 'online-loading' || ui.screen === 'online-landing' || ui.screen === 'online-entry' || ui.screen === 'waiting')) {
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
    syncPano();
    syncRoom3d();
    renderModal(!!opts.resetModalScroll);
    if (state && ui.screen === 'play' && lettersEnabled()) syncLetterNotifications(true);
    if (ui.focusSel) {
      const el = document.querySelector(ui.focusSel);
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      ui.focusSel = null;
    }
    syncMusic();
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
      const info = locTabInfo(l);
      tab.classList.toggle('active', info.active);
      tab.classList.toggle('is-locked', info.locked);
      tab.classList.toggle('is-room-locked', !!info.roomLock);
      if (info.roomLock) tab.setAttribute('data-room-locked', '1');
      else tab.removeAttribute('data-room-locked');
      const name = tab.querySelector('.loc-tab-name');
      if (name) name.innerHTML = (info.locked ? '<i class="loc-lock" aria-hidden="true">锁</i>' : '') + esc(l.name);
      const meta = tab.querySelector('.loc-tab-meta');
      if (meta) meta.textContent = info.meta;
      if (info.locked) tab.setAttribute('aria-label', l.name + '（' + info.label + '）');
      else tab.removeAttribute('aria-label');
    });
  }

  function updateHotspotMarks() {
    if (!state) return;
    const loc = locationOf(state.location);
    if (!loc) return;
    const vis = visibleHotspotsIn(loc);
    const searchedCount = vis.filter(function (h) { return !!state.searched[h.id]; }).length;
    const progress = app.querySelector('.loc-progress');
    if (progress) progress.textContent = '已查 ' + searchedCount + '/' + vis.length;
    app.querySelectorAll('.hotspot[data-hotspot]').forEach(function (btn) {
      const id = btn.getAttribute('data-hotspot');
      const h = vis.filter(function (x) { return x.id === id; })[0];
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
      inventory: s.inventory, flags: s.flags, doors: s.doors,
      result: s.result, online: s.online
    });
  }

  function sceneStructureKeyFor(s) {
    if (!s || !CD) return '';
    const loc = locationOf(s.location);
    const visHot = loc && G.visibleHotspots ? G.visibleHotspots(s, CD, loc).map(function (h) { return h.id; }) : [];
    const visLetters = lettersEnabled() && G.visibleLetters ? G.visibleLetters(s, CD).map(function (l) { return l.id; }) : [];
    const doorOpen = escapeDoors().filter(function (d) { return G.doorStatus(s, CD, d.id).open; }).map(function (d) { return d.id; });
    const roomLocks = CD.locations.filter(function (l) { return l.id !== s.location && hasRoomFlow() && !!G.roomLockInfo(s, CD, l.id); }).map(function (l) { return l.id; });
    const items = escapeItems().filter(function (it) { return G.hasItem(s, it.id); }).map(function (it) { return it.id; });
    return JSON.stringify({ loc: s.location, visHot: visHot, visLetters: visLetters, doorOpen: doorOpen, roomLocks: roomLocks, items: items });
  }

  function updateAfterRemoteChange(prev, next) {
    const structureChanged = sceneStructureKeyFor(prev) !== sceneStructureKeyFor(next);
    if (structureChanged) {
      render();
      syncLetterNotifications(true);
      return;
    }
    updateHud();
    updateHotspotMarks();
    updateLocTabs();
    updateOnlineStrip();
    updateLetterDot();
    if (ui.modal) {
      if (ui.modal.type === 'board') refreshBoardModal();
      else if (ui.modal.type === 'interrogation') updateQuestionList();
      else if (ui.modal.type === 'hotspot') renderModal(false);
      else if (ui.modal.type === 'evidence') renderModal(false);
      else if (ui.modal.type === 'door' || ui.modal.type === 'item' || ui.modal.type === 'letters') renderModal(false);
      else if (ui.modal.type === 'report') syncReportFormFromState();
      else if (ui.modal.type === 'team' || ui.modal.type === 'feed' || ui.modal.type === 'roles') renderModal(false);
    }
    updateProposalUI();
    syncLetterNotifications(true);
  }

  function mergeAppliedPushState(next) {
    if (!isOnlineGame() || !OS || !state || !next || !state.phase || !next.phase) return next;
    if (state.caseId && next.caseId && state.caseId !== next.caseId) return next;
    try {
      return OS.mergeState(state, next, onlineCtx(), CD, G);
    } catch (e) {
      console.warn('[CD] merge applied push failed:', e);
      return next;
    }
  }

  function applyServerState(next, status) {
    if (!next || next.phase === undefined) return;
    if (online.starting && status === 'waiting') return;
    if (next.caseId) ensureCaseFor(next.caseId);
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
      resetLetterNotified(false);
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
    if (view.caseId) ensureCaseFor(view.caseId);
    online.active = true;
    online.seat = view.seat;
    const row = (view.seats || []).filter(function (s) { return s.seatIndex === view.seat; })[0];
    if (row && row.name) online.name = row.name;
    online.view = view;
    online.netOnline = OC ? OC.getNetOnline() : true;
    state = null;
    clearLetterReadStore();
    resetLetterNotified(false);
    ui.letterNewIds = [];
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
    clearLetterReadStore();
    resetLetterNotified(false);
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
    const lockedDoor = lockedDoorFor(locationId);
    if (lockedDoor) {
      openDoorModal(lockedDoor.id);
      showToast(lockedDoor.lockedText || '门禁锁定');
      return;
    }
    const roomLock = roomLockFor(locationId);
    if (roomLock) {
      showToast(roomLock.message);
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
      if (res.locked && res.door) {
        openDoorModal(res.door.id || res.doorId || (lockedDoorFor(locationId) || {}).id);
        showToast(res.message || res.error || '门禁锁定');
        return;
      }
      if (res.locked && res.roomLock) {
        if (ui.modal && ui.modal.type === 'move') {
          ui.modal = null;
          ui.modalStack = [];
          renderModal();
        }
        showToast(res.message || '地点尚未解锁');
        return;
      }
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

  function portalClick(portalId) {
    if (!state || ui.screen !== 'play') return;
    const p = portalOf(portalId);
    if (!p) return;
    const st = portalDoorStatus(p);
    if (st.door && !st.open) {
      openDoorModal(st.door.id);
      showToast(st.door.lockedText || '门禁锁定');
      return;
    }
    if (st.roomLock) {
      showToast(st.roomLock.message);
      return;
    }
    moveLocation(p.to);
  }

  function doSearch(hotspotId) {
    const res = G.searchHotspot(state, CD, state.location, hotspotId, roleOpts());
    if (!res.ok) {
      if (res.timeout) {
        showToast(res.error || '供氧耗尽');
        render();
        return;
      }
      if (res.needItem) {
        const need = itemOf(res.needItem);
        showToast(res.message || ('需要道具：' + (need ? need.name : res.needItem)));
        renderModal(false);
        return;
      }
      showToast(res.message || res.error || '无法搜查');
      renderModal(false);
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
      if (res.item && res.itemAdded) text += '，获得道具「' + res.item.name + '」';
      appendFeed(res.evidence && res.added ? 'evidence' : 'search', text);
      schedulePush(160);
    } else {
      save();
    }
    if (res.evidence && res.added) showToast('发现证物：' + res.evidence.name);
    else if (res.item && res.itemAdded) showToast('获得道具：' + res.item.name);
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
      if (isTimedOutNow()) {
        render();
      } else {
        renderModal(false);
        updateHud();
      }
    } else if (res.timeout) {
      showToast(res.error || '供氧耗尽');
      render();
    } else {
      ui.puzzleError = res.error || '开锁失败';
      renderModal(false);
    }
  }

  function moveLocation(locationId) {
    if (isOnlineGame()) { onlineMoveClick(locationId); return; }
    const res = G.moveTo(state, CD, locationId);
    if (!res.ok) {
      if (res.timeout) {
        showToast(res.error || '供氧耗尽');
        render();
        return;
      }
      if (res.locked && res.door) {
        openDoorModal(res.door.id || res.doorId);
        showToast(res.message || res.error || '门禁锁定');
        return;
      }
      if (res.locked && res.roomLock) {
        showToast(res.message || '地点尚未解锁');
        return;
      }
      showToast(res.error || '无法前往');
      return;
    }
    save();
    if (res.moved && res.firstVisit) showToast('前往' + res.location.name + '（耗时 ' + res.cost + ' 分钟）');
    if (ui.modal) closeModal();
    render();
    window.scrollTo(0, 0);
  }

  function openDoorModal(doorId) {
    if (!doorOf(doorId)) return;
    if (isTimedOutNow()) { syncTimeoutLayer(); return; }
    if (ui.modal && ui.modal.type !== 'door') pushModal({ type: 'door', doorId: doorId });
    else openModal({ type: 'door', doorId: doorId });
  }

  function openItemModal(itemId) {
    if (!itemOf(itemId)) return;
    if (ui.modal && ui.modal.type !== 'item') pushModal({ type: 'item', itemId: itemId });
    else openModal({ type: 'item', itemId: itemId });
  }

  function doorUseItem(doorId, itemId) {
    const res = G.applyDoorItem(state, CD, doorId, itemId, isOnlineGame() ? { actor: online.seat } : undefined);
    if (!res.ok) {
      if (res.timeout) {
        showToast(res.error || '供氧耗尽');
        render();
        return;
      }
      ui.doorError = res.message || res.error || '无法使用道具';
      showToast(ui.doorError);
      renderModal(false);
      return;
    }
    if (!res.already) {
      if (isOnlineGame()) {
        const door = doorOf(doorId);
        const item = itemOf(itemId);
        appendFeed('door', '在「' + (door ? door.name : '门禁') + '」使用了「' + (item ? item.name : itemId) + '」');
        schedulePush(160);
      } else {
        save();
      }
    }
    ui.doorError = null;
    if (res.open) showToast('门禁已解锁');
    else if (res.message) showToast(res.message);
    render({ resetModalScroll: false });
  }

  function submitDoorCode(form) {
    const doorId = form.getAttribute('data-door');
    const door = doorOf(doorId);
    if (!door) return;
    const status = G.doorStatus(state, CD, doorId);
    const step = status.nextStep;
    const len = step && step.type === 'code' ? (step.length || 4) : 4;
    const input = form.querySelector('input[name="code"]');
    const value = (input ? input.value : '').replace(/\D/g, '');
    if (value.length !== len) {
      ui.doorError = '请输入 ' + len + ' 位数字权限码。';
      renderModal(false);
      return;
    }
    const res = G.solveDoorCode(state, CD, doorId, value, isOnlineGame() ? { actor: online.seat } : undefined);
    if (res.ok) {
      ui.doorError = null;
      if (!res.already) {
        if (isOnlineGame()) {
          appendFeed('door', '解锁了「' + door.name + '」');
          schedulePush(160);
        } else {
          save();
        }
      }
      showToast(res.message || '门禁已解锁');
      render({ resetModalScroll: false });
    } else if (res.wrong) {
      ui.doorError = res.message + '（耗时 ' + res.cost + ' 分钟）';
      markLocalChanged(220);
      if (isTimedOutNow()) {
        render();
      } else {
        renderModal(false);
        updateHud();
      }
    } else if (res.timeout) {
      showToast(res.error || '供氧耗尽');
      render();
    } else {
      ui.doorError = res.error || res.message || '解锁失败';
      renderModal(false);
    }
  }

  function askQuestion(interrogationId) {
    const res = G.askQuestion(state, CD, interrogationId, roleOpts());
    if (!res.ok) {
      if (res.timeout) {
        showToast(res.error || '供氧耗尽');
        render();
        return;
      }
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
    } else if (res.timeout) {
      showToast(res.error || '供氧耗尽');
      render();
      return;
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
      if (res.timeout) {
        showToast(res.error || '供氧耗尽');
        render();
        return;
      }
      ui.reportError = res.error || '提交失败';
      renderModal(false);
      if (res.missingFlags) showToast(res.error || '请先完成逃生目标');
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
    if (isTimedOutNow() && ui.screen === 'play'
      && act !== 'timeout-truth' && act !== 'timeout-restart'
      && act !== 'close-modal' && act !== 'modal-back') {
      return;
    }
    if (act === 'pick-case') {
      e.preventDefault();
      pickCase(el.getAttribute('data-case'));
    } else if (act === 'cases-home') {
      backToCases();
    } else if (act === 'start') {
      startNew();
    } else if (act === 'continue') {
      continueSaved();
    } else if (act === 'open-help') {
      openModal({ type: 'help' });
    } else if (act === 'toggle-music') {
      toggleMusic();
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
    } else if (act === 'open-letters') {
      openLettersModal();
    } else if (act === 'open-interrogation') {
      if (noInterrogation()) {
        if (lettersEnabled()) openLettersModal();
      } else {
        ui.suspectId = resolveSuspectId(ui.suspectId);
        ui.lastAsked = null;
        openModal({ type: 'interrogation' });
      }
    } else if (act === 'open-report') {
      openModal({ type: 'report' });
    } else if (act === 'close-modal') {
      closeModal();
    } else if (act === 'modal-back') {
      popModal();
    } else if (act === 'toggle-pano') {
      togglePano();
    } else if (act === 'toggle-room3d') {
      toggleRoom3d();
    } else if (act === 'toggle-scene-tip') {
      toggleSceneTip();
    } else if (act === 'pano-walk') {
      if (window.CDPano && typeof window.CDPano.setNode === 'function') window.CDPano.setNode(el.getAttribute('data-node'));
    } else if (act === 'open-hotspot') {
      openHotspot(el.getAttribute('data-hotspot'));
    } else if (act === 'portal') {
      portalClick(el.getAttribute('data-portal'));
    } else if (act === 'open-door') {
      openDoorModal(el.getAttribute('data-door'));
    } else if (act === 'open-item') {
      openItemModal(el.getAttribute('data-item'));
    } else if (act === 'door-use-item') {
      doorUseItem(el.getAttribute('data-door'), el.getAttribute('data-item'));
    } else if (act === 'timeout-truth') {
      openModal({ type: 'truth' });
    } else if (act === 'timeout-restart') {
      if (isOnlineGame()) onlineLeave();
      else restartCase();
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
    } else if (kind === 'door-code') {
      e.preventDefault();
      submitDoorCode(form);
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
      getCase: function () { return CD; },
      getState: function () { return isOnlineGame() ? state : null; },
      onWaiting: function (view) { handleWaiting(view); },
      onState: function (merged, meta) { applyServerState(merged, meta && meta.status); },
      onPushApplied: function (next, status) {
        const merged = mergeAppliedPushState(next);
        applyServerState(merged, status);
        if (merged !== next && sharedContentKey(merged) !== sharedContentKey(next)) schedulePush(60);
      },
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
    ensureNetBanner();
    updateNetBanner();

    const explicitCase = caseParam();
    const explicitRoom = roomParamCode();
    let caseId = explicitCase;
    if (!caseId && (explicitRoom || readSavedSessionRoom())) {
      caseId = storedCaseId();
      if (!caseId) {
        const list = caseList();
        caseId = list.length ? list[0].id : '';
      }
    }
    if (!caseId || !setCase(caseId, { keepRoom: true })) {
      ui.screen = 'cases';
      applyDocumentMeta();
      render();
      return;
    }

    ui.screen = 'online-loading';
    applyDocumentMeta();
    render();
    const fallbackLanding = function () {
      if (!online.active && ui.screen === 'online-loading') {
        if (!explicitCase && !explicitRoom) {
          ui.screen = 'cases';
          replaceQuery({});
          applyDocumentMeta();
        } else {
          ui.screen = explicitRoom ? 'online-entry' : 'online-landing';
        }
        render();
      }
    };
    const savedRoom = readSavedSessionRoom();
    if (explicitRoom && savedRoom && explicitRoom !== savedRoom) {
      Promise.resolve(false).then(fallbackLanding, fallbackLanding);
      return;
    }
    let p;
    try { p = OC.tryRestore(); } catch (e) { p = Promise.resolve(false); }
    Promise.resolve(p).then(fallbackLanding, fallbackLanding);
  }

  if (ONLINE_ONLY) bootOnline();
  else {
    const explicitCase = caseParam();
    if (explicitCase && setCase(explicitCase)) ui.screen = 'landing';
    else ui.screen = 'cases';
    applyDocumentMeta();
    render();
  }
})();
