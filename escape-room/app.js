/**
 * app.js — 密室逃脱 应用主控（window.ESApp）
 * 串联：章节数据 + 状态机 + 3D 引擎 + DOM 界面 + 本地存档 + 联机桥接点。
 */
(function (global) {
  'use strict';

  var CHAPTER_ID = '';
  var SAVE_KEY = '';
  var chapter = null;

  var App = {
    chapter: null,
    state: null,
    actor: 'local',
    online: null,
    selectedItem: null,
    usingItem: false,
    nearId: null,
    shownIntros: {},
    cutsceneQueue: [],
    cutscenePlaying: false,
    gainQueue: [],
    gainShowing: false,
    pendingEnding: false,
    pendingResult: null,
    endedShown: false,
    puzzleEditor: null,
    watchOpenKey: '',
    watchClosedKey: '',
    _suppressModalPump: false,
    tickTimer: null,
    exitTimer: null,
    lastExitSig: '',
    booted: false,
    fatal: false
  };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { if (global.ESAudio) global.ESAudio.play(name); }
  function bgmSync() {
    if (!global.ESAudio || !global.ESAudio.playBgm) return;
    if (chapter && chapter.bgm) global.ESAudio.playBgm(chapter.bgm);
    else global.ESAudio.stopBgm();
  }
  function bgmStop() { if (global.ESAudio && global.ESAudio.stopBgm) global.ESAudio.stopBgm(); }
  function isOnlineControlled() {
    return !!(App.online && typeof App.online.active === 'function' && App.online.active());
  }

  /* ---------------- 章节路由 ---------------- */

  function chapterParam() {
    try {
      var m = /[?&]chapter=([^&#]+)/.exec(global.location.search || '');
      var id = m ? decodeURIComponent(m[1]) : '';
      return (id && global.ES_CHAPTERS && global.ES_CHAPTERS[id]) ? id : '';
    } catch (e) { return ''; }
  }
  function roomParam() {
    try {
      var m = /[?&]room=(\d{4})(?:&|$)/.exec(global.location.search || '');
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }
  function defaultChapterId() {
    var ks = global.ES_CHAPTERS ? Object.keys(global.ES_CHAPTERS) : [];
    return ks.length ? ks[0] : '';
  }
  function saveKeyFor(id) { return 'escape-room-save-v1:' + id; }
  function setDocTitle(ch) {
    global.document.title = ch ? ('密室逃脱 · ' + (ch.title || ch.id)) : '密室逃脱';
  }
  function chapterHasSave(id) {
    try {
      var raw = localStorage.getItem(saveKeyFor(id));
      if (!raw) return false;
      var o = JSON.parse(raw);
      return !!(o && o.state && o.state.chapterId === id && o.state.phase === 'playing');
    } catch (e) { return false; }
  }

  /* ---------------- 存档 ---------------- */

  function saveLocal(state) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, savedAt: Date.now(), state: state })); } catch (e) {}
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.state || o.state.chapterId !== chapter.id) return null;
      if (o.state.phase !== 'playing') return null;
      if (!chapter.rooms[o.state.room]) return null;
      if (!o.state.stats || !o.state.stats.startedAt) return null;
      return o;
    } catch (e) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  }

  /* ---------------- 场景元数据 / 可见性 ---------------- */

  function buildMeta(room) {
    var m = {};
    (room && room.objects || []).forEach(function (o) {
      var verb = o.kind === 'item' ? '拾取' : o.kind === 'mechanism' ? '调查' : o.kind === 'solo' ? '进入' : '查看';
      m[o.id] = { verb: verb, name: o.name || o.id, radius: o.radius || 2.2 };
    });
    return m;
  }

  function makeVisFn(sceneId) {
    return function (id) {
      var obj = ESState.findObject(chapter, sceneId, id);
      if (!obj) return true;
      return ESState.objectVisible(obj, App.state);
    };
  }

  function loadScene(sceneKey) {
    var room = chapter.rooms[sceneKey];
    var def = global.ES_SCENES && global.ES_SCENES[sceneKey];
    if (!room || !def) {
      console.error('[ESApp] scene missing:', sceneKey);
      ESUI.toast('场景尚未就绪：' + sceneKey);
      return false;
    }
    ESEngine.loadRoom(sceneKey, def, App.state);
    ESEngine.setMeta(buildMeta(room));
    ESEngine.syncState(App.state, makeVisFn(sceneKey));
    ESUI.setRoomName(room.name);
    App.nearId = null;
    return true;
  }

  /* ---------------- 渲染派生 ---------------- */

  function updateSoloBanner() {
    var st = App.state;
    if (!st) { ESUI.setSoloBanner(null); return; }
    var vscene = ESState.viewerScene(st, App.actor);
    var solo = st.solo;
    if (solo && solo.scene === vscene && solo.by === App.actor) {
      ESUI.setSoloBanner('独自在' + (chapter.rooms[vscene].name || vscene) + '中探索 · 走到出口可返回');
    } else if (solo && solo.by !== App.actor) {
      var who = (App.online && App.online.seatName) ? App.online.seatName(solo.by) : (solo.by === 'local' ? '你' : '队友');
      ESUI.setSoloBanner(who + ' 正在' + (chapter.rooms[solo.scene] ? chapter.rooms[solo.scene].name : '夹道') + '中探索');
    } else {
      ESUI.setSoloBanner(null);
    }
  }

  function tick() {
    var st = App.state;
    if (!st) return;
    var stats = st.stats || {};
    var end = st.phase === 'ended' ? (stats.endedAt || Date.now()) : Date.now();
    ESUI.setTimer(Math.max(0, end - (stats.startedAt || end)));
  }

  function startTimers() {
    stopTimers();
    App.tickTimer = setInterval(tick, 500);
    App.exitTimer = setInterval(function () { App.updateExitPrompt(); }, 140);
    tick();
  }
  function stopTimers() {
    if (App.tickTimer) { clearInterval(App.tickTimer); App.tickTimer = null; }
    if (App.exitTimer) { clearInterval(App.exitTimer); App.exitTimer = null; }
  }

  function refreshDerived(opts) {
    opts = opts || {};
    var st = App.state;
    if (!st) return;
    var vscene = ESState.viewerScene(st, App.actor);
    var prevScene = ESEngine.getSceneKey();
    var sceneChanged = prevScene !== vscene;
    if (sceneChanged) {
      if (!loadScene(vscene)) return;
      var room = chapter.rooms[vscene];
      if (room && room.intro && !App.shownIntros[vscene]) {
        App.shownIntros[vscene] = true;
        ESUI.toast(room.intro.replace(/\n/g, ' '));
      }
    } else {
      ESEngine.syncState(st, makeVisFn(vscene));
    }
    if (App.selectedItem && (!st.inventory || st.inventory.indexOf(App.selectedItem) < 0)) {
      App.selectedItem = null;
      App.usingItem = false;
    }
    if (!App.selectedItem) App.usingItem = false;
    ESUI.setSelectedItem(App.selectedItem);
    ESUI.setUsingItem(App.usingItem);
    ESUI.renderInventory(st);
    updateSoloBanner();
    App.updateExitPrompt();
    if (st.phase === 'ended') {
      stopTimers();
      tick();
      clearSave();
    } else if (!opts.fromRemote && !isOnlineControlled()) {
      saveLocal(st);
    }
  }

  /* ---------------- 出口判定 ---------------- */

  App.currentExit = function () {
    var st = App.state;
    if (!st || st.phase !== 'playing') return null;
    var vscene = ESState.viewerScene(st, App.actor);
    var room = chapter.rooms[vscene];
    if (!room) return null;
    var exits = [room.exit, room.back].filter(function (e) { return e && e.zone; });
    if (!exits.length) return null;
    var pos = ESEngine.getPlayerPos();
    var hit = null, hitD = Infinity;
    exits.forEach(function (e) {
      var dx = pos.x - e.zone.x, dz = pos.z - e.zone.z;
      var d2 = dx * dx + dz * dz;
      if (d2 <= e.zone.r * e.zone.r && d2 < hitD) { hit = e; hitD = d2; }
    });
    var ex = hit || room.exit || room.back;
    var inZone = !!hit;
    var unlocked = ex.soloReturn ? true : (!ex.requires || ESState.cond(ex.requires, st));
    return {
      scene: vscene, room: room, ex: ex, inZone: inZone, unlocked: unlocked,
      to: ex.to, label: ex.label || '前往下一处', lockedText: ex.lockedText || '现在还过不去。'
    };
  };

  App.updateExitPrompt = function () {
    if (App.fatal) return;
    var info = null, cur = null;
    if (App.state && !ESUI.isCutsceneActive()) {
      cur = App.currentExit();
      if (cur && cur.inZone) {
        info = { visible: true, enabled: cur.unlocked, label: cur.label, hint: '' };
        if (isOnlineControlled() && App.online.decorateExit) {
          info = App.online.decorateExit(info, cur);
        }
      }
    }
    if (global.ESEngine && ESEngine.setExitAnchor) {
      ESEngine.setExitAnchor(info && cur && cur.inZone && cur.ex && cur.ex.zone ? { x: cur.ex.zone.x, z: cur.ex.zone.z, object: cur.ex.object || null } : null);
    }
    var sig = JSON.stringify(info || null);
    if (sig === App.lastExitSig) {
      if (global.ESEngine && ESEngine.refreshExit) ESEngine.refreshExit();
      return;
    }
    App.lastExitSig = sig;
    ESUI.updateExit(info);
    if (global.ESEngine && ESEngine.refreshExit) ESEngine.refreshExit();
  };

  App.exitClick = function () {
    if (!App.state || App.state.phase !== 'playing') return;
    if (isOnlineControlled() && App.online.handleExitClick) {
      App.online.handleExitClick(App.currentExit());
      return;
    }
    App.doExit();
  };

  App.doExit = function () {
    var cur = App.currentExit();
    if (!cur || !cur.inZone) return;
    var ex = cur.ex;
    if (ex.soloReturn) {
      App.dispatch({ type: 'leaveSolo', actor: App.actor });
      return;
    }
    if (!ex.to) return;
    if (!cur.unlocked) { ESUI.toast(cur.lockedText); return; }
    if (App.state.solo) { ESUI.toast('先离开夹道。'); return; }
    App.dispatch({ type: 'enterRoom', room: ex.to, viaExit: true, actor: App.actor });
  };

  /* ---------------- 事件处理 ---------------- */

  function puzzleSessionKey(ses) {
    return ses && ses.sid ? String(ses.sid) : '';
  }

  function closeModalQuietly() {
    App._suppressModalPump = true;
    try {
      if (ESUI.anyModalOpen()) ESUI.closeModal();
    } finally {
      App._suppressModalPump = false;
    }
  }

  function closeWatchModal(key) {
    if (!App.watchOpenKey) return;
    if (key && App.watchOpenKey !== key) return;
    var k = App.watchOpenKey;
    App.watchOpenKey = '';
    if (ESUI.getWatchKey && ESUI.getWatchKey() === k) closeModalQuietly();
  }

  var watchSyncing = false;

  function syncPuzzleWatch(allowOpen) {
    if (!App.state || watchSyncing) return;
    watchSyncing = true;
    try {
      var st = App.state;
      var ses = st.phase === 'playing' ? st.puzzle : null;
      var active = !!(ses && ses.id && !(st.solved && st.solved[ses.id]) && ses.by !== App.actor && chapter.puzzles[ses.id]);
      var key = active ? puzzleSessionKey(ses) : '';
      if (!key) active = false;
      if (App.watchOpenKey) {
        if (!active || key !== App.watchOpenKey) {
          var oldKey = App.watchOpenKey;
          App.watchOpenKey = '';
          if (ESUI.getWatchKey && ESUI.getWatchKey() === oldKey) closeModalQuietly();
        }
      }
      if (!active) return;
      if (key === App.watchClosedKey) return;
      if (App.watchOpenKey === key) {
        if (ESUI.getWatchKey && ESUI.getWatchKey() === key) ESUI.updateWatchDraft(key, ses.draft);
        return;
      }
      if (!allowOpen) return;
      if (ESUI.anyModalOpen() || App.cutscenePlaying || ESUI.isCutsceneActive()) return;
      var p = chapter.puzzles[ses.id];
      if (!p) return;
      var name = '队友';
      if (isOnlineControlled() && App.online && App.online.seatName) name = App.online.seatName(ses.by) || '队友';
      App.watchOpenKey = key;
      ESUI.openPuzzle(p, App.state, {
        watch: true,
        watchKey: key,
        draft: ses.draft,
        watchBy: name,
        onWatchClose: function () {
          if (App.watchOpenKey === key) App.watchOpenKey = '';
          App.watchClosedKey = key;
        }
      });
    } finally {
      watchSyncing = false;
    }
  }

  function processEvents(events, opts) {
    opts = opts || {};
    var eventsArr = events || [];
    var gainEvents = [];
    eventsArr.forEach(function (ev) {
      if (!ev) return;
      switch (ev.type) {
        case 'toast':
          ESUI.toast(ev.text);
          break;
        case 'gain':
          gainEvents.push({ id: ev.item, name: ev.name });
          break;
        case 'pickup':
          sfx('pickup');
          break;
        case 'clue':
          sfx('open');
          ESUI.showClue(ev.title || '线索', ev.text || '');
          break;
        case 'openPuzzle': {
          sfx('open');
          var p = chapter.puzzles[ev.puzzleId];
          if (p) {
            var ses = App.state && App.state.puzzle;
            if (isOnlineControlled() && ses && ses.by === App.actor) {
              App.puzzleEditor = { pid: p.id, sid: ses.sid || '' };
            } else {
              App.puzzleEditor = null;
            }
            ESUI.openPuzzle(p, App.state, {
              onSolve: function (pid) { App.dispatch({ type: 'solvePuzzle', puzzle: pid, actor: App.actor }); },
              onFail: function (pid) { App.dispatch({ type: 'puzzleFail', puzzle: pid, actor: App.actor }); },
              onDraft: function (draft) {
                if (isOnlineControlled() && App.online && App.online.puzzleDraft) App.online.puzzleDraft(p.id, draft);
              },
              onCancel: function () {
                if (App.puzzleEditor && App.puzzleEditor.pid === p.id) App.puzzleEditor = null;
                if (isOnlineControlled() && App.online && App.online.puzzleCancel) App.online.puzzleCancel(p.id);
              }
            });
          }
          break;
        }
        case 'watchPuzzle': {
          var ws = ev.session || (App.state && App.state.puzzle);
          if (ev.force && ws) {
            var wk = puzzleSessionKey(ws);
            if (wk && App.watchClosedKey === wk) App.watchClosedKey = '';
          }
          break;
        }
        case 'watchClose':
          closeWatchModal(ev.key);
          break;
        case 'puzzleLost':
          if (App.puzzleEditor && App.puzzleEditor.pid === ev.pid) {
            App.puzzleEditor = null;
            closeModalQuietly();
          }
          break;
        case 'solved': {
          sfx('solve');
          var sp = chapter.puzzles[ev.puzzleId];
          if (sp) ESUI.toast('解开了：' + (sp.title || sp.name || ''));
          break;
        }
        case 'wrong':
          sfx('wrong');
          ESUI.toast('不对，再想想。');
          break;
        case 'hint':
          sfx('hint');
          if (ESUI.isHintPanelOpen()) App.openHints();
          else ESUI.toast(ev.text || '提示已更新');
          break;
        case 'used':
          break;
        case 'roomEntered':
          sfx('open');
          break;
        case 'cutscene': {
          sfx('cutscene');
          var cs = (chapter.cutscenes || {})[ev.id];
          if (cs) App.cutsceneQueue.push(cs);
          break;
        }
        case 'ending':
          sfx('ending');
          App.pendingEnding = true;
          App.pendingResult = ev.result || App.state.result || ESState.computeScore(App.state, chapter);
          break;
        default:
          break;
      }
    });

    if (gainEvents.length) App.gainQueue.push(gainEvents);
    if (opts.quiet) return;
    refreshDerived(opts);
    pumpUi();
  }

  App.applyState = function (state, events, opts) {
    if (state) App.state = state;
    processEvents(events || [], opts || {});
  };

  App.handleResult = function (res, opts) {
    if (res.ok && res.state) App.state = res.state;
    processEvents(res.events || [], opts || {});
    return res;
  };

  App.dispatch = function (action) {
    if (!App.state) return { ok: false, state: null, events: [] };
    if (isOnlineControlled()) return App.online.dispatchLocal(action);
    var res = ESState.reduce(App.state, action, chapter);
    return App.handleResult(res);
  };

  /* ---------------- 过场 / 弹窗排队 / 结算 ---------------- */

  function pumpUi() {
    if (!App.state) return;
    syncPuzzleWatch(false);
    if (App.gainShowing) return;
    if (ESUI.anyModalOpen()) return;
    if (App.gainQueue.length) {
      var batch = App.gainQueue.shift();
      App.gainShowing = true;
      sfx('gain');
      ESUI.showGain(batch, {
        onClose: function () {
          App.gainShowing = false;
          pumpUi();
        }
      });
      return;
    }
    if (pumpCutscenes()) return;
    syncPuzzleWatch(true);
  }

  function pumpCutscenes() {
    if (App.cutscenePlaying || ESUI.isCutsceneActive()) return true;
    if (App.cutsceneQueue.length) {
      var cs = App.cutsceneQueue.shift();
      App.cutscenePlaying = true;
      App.lastExitSig = '';
      ESUI.updateExit(null);
      ESUI.playCutscene(cs, function () {
        App.cutscenePlaying = false;
        pumpUi();
      });
      return true;
    }
    if (App.pendingEnding && App.state && App.state.phase === 'ended') {
      App.pendingEnding = false;
      var result = App.pendingResult || App.state.result || ESState.computeScore(App.state, chapter);
      App.pendingResult = result;
      App.endedShown = true;
      ESUI.showEnding(result, {
        onAgain: function () {
          App.endedShown = false;
          if (isOnlineControlled()) {
            ESUI.toast('联机模式请返回大厅重新开局。');
            App.toLanding();
          } else {
            App.newGame();
          }
        },
        onHome: function () {
          App.endedShown = false;
          App.toLanding();
        }
      });
      return true;
    }
    return false;
  }

  /* ---------------- 交互 ---------------- */

  App.setSelectedItem = function (id) {
    if (id && App.state && App.state.inventory.indexOf(id) < 0) id = null;
    App.selectedItem = id || null;
    App.usingItem = false;
    ESUI.setSelectedItem(App.selectedItem);
    ESUI.setUsingItem(false);
    if (App.state) ESUI.renderInventory(App.state);
  };

  App.setUsingItem = function (on) {
    var usable = false;
    if (App.selectedItem && chapter && chapter.useItems) {
      usable = chapter.useItems.some(function (r) { return r.item === App.selectedItem; });
    }
    App.usingItem = !!(on && App.selectedItem && usable);
    ESUI.setUsingItem(App.usingItem);
    if (App.state) ESUI.renderInventory(App.state);
  };

  App.onPlayerMove = function () {
    if (App.selectedItem || App.usingItem) App.setSelectedItem(null);
  };

  App.onInteract = function (id) {
    if (!App.state || App.state.phase !== 'playing') return;
    if (ESUI.isCutsceneActive()) return;
    if (App.selectedItem && App.usingItem) {
      var res = App.dispatch({ type: 'useItem', item: App.selectedItem, target: id, actor: App.actor });
      if (res && res.ok) App.setSelectedItem(null);
      return;
    }
    App.dispatch({ type: 'interact', id: id, actor: App.actor });
  };

  App.requestExitRoom = function () {
    if (!isOnlineControlled() || ESUI.anyModalOpen() || ESUI.isCutsceneActive()) return;
    var host = !!(global.ESOnline && typeof global.ESOnline.isHost === 'function' && global.ESOnline.isHost());
    ESUI.showExitConfirm({
      isHost: host,
      onConfirm: function () { App.toLanding(); }
    });
  };

  App.openHints = function () {
    if (!App.state) return;
    var entries = [];
    Object.keys(chapter.puzzles).forEach(function (pid) {
      var p = chapter.puzzles[pid];
      if (!p.hints || !p.hints.length) return;
      if (App.state.solved[pid]) return;
      if (!ESState.puzzleReachable(chapter, App.state, pid, App.actor)) return;
      entries.push({ puzzle: p, level: ESState.hintLevel(App.state, pid) });
    });
    ESUI.openHintPanel(entries, {
      onHint: function (pid) { App.dispatch({ type: 'hint', puzzle: pid, actor: App.actor }); },
      onClose: function () { App.lastExitSig = ''; }
    });
  };

  App.onEscape = function () {
    ESUI.handleEscape();
  };

  /* ---------------- 生命周期 ---------------- */

  App.startWithState = function (state, opts) {
    opts = opts || {};
    App.state = state;
    App.actor = opts.actor || 'local';
    App.selectedItem = null;
    App.usingItem = false;
    App.nearId = null;
    App.shownIntros = {};
    App.cutsceneQueue = [];
    App.cutscenePlaying = false;
    App.gainQueue = [];
    App.gainShowing = false;
    App.pendingEnding = false;
    App.pendingResult = null;
    App.endedShown = false;
    App.puzzleEditor = null;
    App.watchOpenKey = '';
    App.watchClosedKey = '';
    App._suppressModalPump = false;
    App.lastExitSig = '';
    ESUI.hideLanding();
    ESUI.showHUD(true);
    ESUI.setOnlineMode(isOnlineControlled());
    bgmSync();
    if (ESEngine.getSceneKey()) ESEngine.unload();
    refreshDerived({ fromRemote: true });
    var vscene = ESState.viewerScene(state, App.actor);
    if (opts.showIntro !== false && chapter.rooms[vscene] && !App.shownIntros[vscene]) {
      App.shownIntros[vscene] = true;
      ESUI.toast((chapter.rooms[vscene].intro || '').replace(/\n/g, ' '));
    }
    startTimers();
  };

  App.newGame = function () {
    clearSave();
    App.shownIntros = {};
    var state = ESState.newState(chapter, { startedAt: Date.now() });
    state.flags['visited_' + chapter.startRoom] = true;
    App.startWithState(state, { actor: 'local', showIntro: true });
  };

  App.continueGame = function () {
    var sv = loadSave();
    if (!sv) { App.newGame(); return; }
    App.startWithState(sv.state, { actor: 'local', showIntro: false });
  };

  App.showLanding = function () {
    ESUI.closeModal();
    bgmStop();
    if (ESEngine.getSceneKey()) ESEngine.unload();
    ESUI.showHUD(false);
    ESUI.setOnlineMode(false);
    ESUI.setSoloBanner(null);
    ESUI.updateExit(null);
    App.lastExitSig = '';
    var hasSave = !isOnlineControlled() && !!loadSave();
    ESUI.showLanding({ hasSave: hasSave });
  };

  App.showChapterSelect = function () {
    setDocTitle(null);
    bgmStop();
    stopTimers();
    App.state = null;
    App.selectedItem = null;
    App.usingItem = false;
    App.gainQueue = [];
    App.gainShowing = false;
    App.endedShown = false;
    if (ESEngine.getSceneKey && ESEngine.getSceneKey()) ESEngine.unload();
    ESUI.closeModal();
    ESUI.showHUD(false);
    ESUI.setOnlineMode(false);
    var chapters = global.ES_CHAPTERS || {};
    var items = Object.keys(chapters).map(function (id) {
      return { chapter: chapters[id], hasSave: chapterHasSave(id) };
    }).filter(function (it) { return it.chapter && it.chapter.id; });
    ESUI.showChapterSelect(items);
  };

  App.toLanding = function () {
    stopTimers();
    App.state = null;
    App.selectedItem = null;
    App.usingItem = false;
    App.gainQueue = [];
    App.gainShowing = false;
    App.endedShown = false;
    if (isOnlineControlled() && App.online.leaveIfNeeded) {
      App.online.leaveIfNeeded();
    }
    App.showLanding();
    if (global.ESOnline && typeof global.ESOnline.refreshLanding === 'function') {
      try { global.ESOnline.refreshLanding(); } catch (e) {}
    }
  };

  App.getState = function () { return App.state; };
  App.isPlaying = function () { return !!(App.state && App.state.phase === 'playing'); };
  App.teleport = function (x, z) { ESEngine.teleport(x, z); App.lastExitSig = ''; App.updateExitPrompt(); };

  App.boot = function () {
    if (App.booted) return;
    App.booted = true;

    ESUI.init({
      chapter: null,
      callbacks: {
        onNewGame: function () { App.newGame(); },
        onContinue: function () { App.continueGame(); },
        onSelectItem: function (id) { App.setSelectedItem(id); },
        onUsingChange: function (on) { App.setUsingItem(on); },
        onModalClose: function () {
          App.puzzleEditor = null;
          if (!App._suppressModalPump) pumpUi();
        },
        onExitClick: function () { App.exitClick(); },
        onHintClick: function () { App.openHints(); },
        onExitRoomClick: function () { App.requestExitRoom(); }
      }
    });

    var paramId = chapterParam();
    // 带 room 号深链但未指定章节：回落到第一章（多章后需按房间前缀路由）
    if (!paramId && roomParam()) paramId = defaultChapterId();
    if (!paramId) { App.showChapterSelect(); return; }

    CHAPTER_ID = paramId;
    SAVE_KEY = saveKeyFor(paramId);
    chapter = global.ES_CHAPTERS && global.ES_CHAPTERS[CHAPTER_ID];
    App.chapter = chapter;
    if (!chapter) { App.showFatal('章节数据缺失'); return; }
    setDocTitle(chapter);
    ESUI.setChapter(chapter);

    try {
      ESEngine.init({
        playerStyle: chapter.playerStyle || 'paper',
        canvas: $('es-gl'),
        labels: $('es-labels'),
        exit: $('es-exit'),
        app: $('app'),
        joy: $('es-joy'),
        joyThumb: $('es-joy-thumb'),
        onInteract: function (id) { App.onInteract(id); },
        onNearChange: function (id) { App.nearId = id; },
        onMove: function () { App.onPlayerMove(); },
        onTapGround: function () { App.lastExitSig = ''; App.updateExitPrompt(); }
      });
    } catch (err) {
      console.error('[ESApp] engine init failed:', err);
      App.showFatal('当前设备无法初始化 3D 场景（WebGL 不可用），请更换浏览器或设备后再试。');
      return;
    }

    App.showLanding();

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.es-key,.es-seq-opt,.es-lamp,.es-chip-btn,.es-slot,.es-btn') : null;
      if (t) sfx('click');
    }, { passive: true });

    if (global.ESOnline && typeof global.ESOnline.init === 'function') {
      try { global.ESOnline.init(App); } catch (err2) { console.error('[ESApp] online init:', err2); }
    }
  };

  App.showFatal = function (msg) {
    App.fatal = true;
    var root = $('es-modal-root');
    if (!root) return;
    root.innerHTML = '<div class="es-backdrop"><div class="es-modal"><div class="es-modal-title">无法进入</div><div class="es-modal-text"></div></div></div>';
    var t = root.querySelector('.es-modal-text');
    if (t) t.textContent = msg;
    root.classList.add('has-modal');
  };

  global.ESApp = App;

  function domReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }
  domReady(function () { App.boot(); });
})(window);
