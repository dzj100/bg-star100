/**
 * state.js — 密室逃脱 章节状态机（window.ESState / Node require）
 * 纯逻辑：不碰 DOM、不碰网络。所有动作经 reduce(state, action, chapter) 归约。
 */
(function (root) {
  'use strict';

  var ESState = { schema: 1 };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function nowMs() { return Date.now(); }

  ESState.playerWord = function (count) {
    if (count === 3) return '三';
    if (count === 5) return '五';
    if (count === 6) return '六';
    return '4';
  };

  ESState.localizeText = function (text, count) {
    if (text == null) return '';
    var n = ESState.playerWord(count);
    return String(text)
      .replace(/你们四个人/g, '你们' + n + '个人')
      .replace(/你们四人/g, '你们' + n + '人')
      .replace(/四位客人/g, n + '位客人');
  };

  ESState.newState = function (chapter, opts) {
    opts = opts || {};
    var inv = [];
    Object.keys(chapter.items).forEach(function (id) {
      if (chapter.items[id].initial) inv.push(id);
    });
    return {
      schema: 1,
      chapterId: chapter.id,
      phase: 'playing',
      room: chapter.startRoom,
      flags: {},
      solved: {},
      taken: {},
      inventory: inv,
      stats: {
        startedAt: opts.startedAt || nowMs(),
        endedAt: 0,
        hints: {},
        wrongCodes: 0
      },
      solo: null,
      puzzle: null,
      puzzleSeq: 0
    };
  };

  /* ---------------- 条件判断 ---------------- */

  ESState.cond = function (cond, state) {
    if (cond == null) return true;
    if (Array.isArray(cond)) {
      for (var i = 0; i < cond.length; i++) if (!ESState.cond(cond[i], state)) return false;
      return true;
    }
    if (typeof cond === 'string') return !!state.flags[cond];
    if (cond.all) {
      for (var j = 0; j < cond.all.length; j++) if (!ESState.cond(cond.all[j], state)) return false;
    }
    if (cond.any) {
      var ok = false;
      for (var k = 0; k < cond.any.length; k++) { if (ESState.cond(cond.any[k], state)) { ok = true; break; } }
      if (!ok) return false;
    }
    if (cond.flag && !state.flags[cond.flag]) return false;
    if (cond.notFlag && state.flags[cond.notFlag]) return false;
    if (cond.solved && !state.solved[cond.solved]) return false;
    if (cond.notSolved && state.solved[cond.notSolved]) return false;
    if (cond.has && state.inventory.indexOf(cond.has) < 0) return false;
    if (cond.notHas && state.inventory.indexOf(cond.notHas) >= 0) return false;
    if (cond.taken && !state.taken[cond.taken]) return false;
    return true;
  };

  ESState.objectVisible = function (obj, state) {
    if (!obj) return false;
    if (obj.kind === 'item' && state.taken[obj.id]) return false;
    if (obj.visibleIf && !ESState.cond(obj.visibleIf, state)) return false;
    return true;
  };

  ESState.clueText = function (obj, state) {
    if (!obj) return '';
    if (Array.isArray(obj.texts)) {
      for (var i = 0; i < obj.texts.length; i++) {
        var t = obj.texts[i];
        if (ESState.cond(t['if'], state)) return t.text;
      }
      if (typeof obj.text === 'string') return obj.text;
      return obj.texts.length ? obj.texts[obj.texts.length - 1].text : '';
    }
    return obj.text || '';
  };

  ESState.findObject = function (chapter, sceneId, objId) {
    var room = chapter.rooms[sceneId];
    if (!room || !Array.isArray(room.objects)) return null;
    for (var i = 0; i < room.objects.length; i++) {
      if (room.objects[i].id === objId) return room.objects[i];
    }
    return null;
  };

  ESState.viewerScene = function (state, actor) {
    actor = actor || 'local';
    if (state.solo && state.solo.by === actor) return state.solo.scene;
    return state.room;
  };

  ESState.puzzleReachable = function (chapter, state, puzzleId, actor) {
    var p = chapter.puzzles && chapter.puzzles[puzzleId];
    if (!p || !state) return false;
    var sceneId = '';
    var obj = null;
    var rooms = chapter.rooms || {};
    Object.keys(rooms).forEach(function (sid) {
      if (obj) return;
      var objs = (rooms[sid] && rooms[sid].objects) || [];
      for (var i = 0; i < objs.length; i++) {
        if (objs[i].puzzle === puzzleId) { obj = objs[i]; sceneId = sid; break; }
      }
    });
    if (!obj || !ESState.objectVisible(obj, state)) return false;
    if (sceneId === ESState.viewerScene(state, actor)) return true;
    if (sceneId === chapter.startRoom) return true;
    return !!(state.flags && state.flags['visited_' + sceneId]);
  };

  ESState.itemName = function (chapter, itemId) {
    var it = chapter.items[itemId];
    return it ? it.name : itemId;
  };

  /* ---------------- 计分 / 提示 ---------------- */

  ESState.hintLevel = function (state, puzzleId) {
    return (state.stats && state.stats.hints && state.stats.hints[puzzleId]) || 0;
  };

  ESState.hintCost = function (state, chapter) {
    var costs = (chapter.scoring && chapter.scoring.hintCosts) || [30, 60, 100];
    var total = 0, hints = (state.stats && state.stats.hints) || {};
    Object.keys(hints).forEach(function (pid) {
      var lv = Math.min(costs.length, hints[pid] || 0);
      for (var i = 0; i < lv; i++) total += costs[i] || 0;
    });
    return total;
  };

  ESState.computeScore = function (state, chapter, atMs) {
    var sc = chapter.scoring || {};
    var st = state.stats || {};
    var endAt = st.endedAt || atMs || nowMs();
    var startAt = st.startedAt != null ? st.startedAt : endAt;
    var elapsedMs = Math.max(0, endAt - startAt);
    var base = sc.base != null ? sc.base : 1000;
    var perMin = sc.perMinutePenalty != null ? sc.perMinutePenalty : 5;
    var wrongPen = sc.wrongCodePenalty != null ? sc.wrongCodePenalty : 10;
    var timePenalty = Math.floor(elapsedMs / 60000) * perMin;
    var hintsPenalty = ESState.hintCost(state, chapter);
    var wrongPenalty = (st.wrongCodes || 0) * wrongPen;
    var score = Math.max(0, base - timePenalty - hintsPenalty - wrongPenalty);
    var grades = sc.grades || [['S', 900], ['A', 750], ['B', 600], ['C', 0]];
    var grade = 'C';
    for (var i = 0; i < grades.length; i++) {
      if (score >= grades[i][1]) { grade = grades[i][0]; break; }
    }
    return {
      score: score,
      grade: grade,
      base: base,
      elapsedMs: elapsedMs,
      timePenalty: timePenalty,
      hintsPenalty: hintsPenalty,
      wrongPenalty: wrongPenalty,
      wrongCodes: st.wrongCodes || 0,
      hintsUsed: ESState.totalHints(state)
    };
  };

  ESState.totalHints = function (state) {
    var hints = (state.stats && state.stats.hints) || {};
    var n = 0;
    Object.keys(hints).forEach(function (k) { n += hints[k] || 0; });
    return n;
  };

  /* ---------------- 效果 ---------------- */

  function applyEffects(state, effects, chapter, events) {
    (effects || []).forEach(function (e) {
      if (!e) return;
      if (e.flag) state.flags[e.flag] = e.value === undefined ? true : e.value;
      if (e.addItems) {
        e.addItems.forEach(function (id) {
          if (chapter.items[id] && state.inventory.indexOf(id) < 0) {
            state.inventory.push(id);
            events.push({ type: 'gain', item: id, name: chapter.items[id].name });
          }
        });
      }
      if (e.removeItems) {
        e.removeItems.forEach(function (id) {
          var i = state.inventory.indexOf(id);
          if (i >= 0) state.inventory.splice(i, 1);
        });
      }
      if (e.cutscene) events.push({ type: 'cutscene', id: e.cutscene });
      if (e.toast) events.push({ type: 'toast', text: e.toast });
      if (e.ending) {
        if (state.phase !== 'ended') {
          state.phase = 'ended';
          state.stats.endedAt = nowMs();
          state.result = ESState.computeScore(state, chapter);
          events.push({ type: 'ending', result: state.result });
        }
      }
    });
  }

  function fail(msg) {
    return { ok: false, state: null, events: [{ type: 'toast', text: msg || '现在还不能这么做。' }] };
  }

  /* ---------------- 动作归约 ---------------- */

  function reduce(state, action, chapter) {
    if (!state || !action) return fail();
    var s = clone(state);
    var events = [];
    var actor = action.actor || 'local';
    var sceneId = ESState.viewerScene(s, actor);
    var room = chapter.rooms[sceneId];

    switch (action.type) {
      case 'interact': {
        var obj = ESState.findObject(chapter, sceneId, action.id);
        if (!obj) return fail('这里没有可以调查的东西。');
        if (!ESState.objectVisible(obj, s)) return fail('这里没有可以调查的东西。');
        if (obj.kind === 'item') {
          if (s.taken[obj.id]) return fail('已经拿过了。');
          s.taken[obj.id] = true;
          var itemId = obj.item || obj.id;
          if (chapter.items[itemId] && s.inventory.indexOf(itemId) < 0) {
            s.inventory.push(itemId);
            events.push({ type: 'gain', item: itemId, name: chapter.items[itemId].name });
          }
          events.push({ type: 'pickup', objectId: obj.id, item: itemId });
          return { ok: true, state: s, events: events };
        }
        if (obj.kind === 'clue') {
          events.push({ type: 'clue', objectId: obj.id, title: obj.name, text: ESState.clueText(obj, s) });
          return { ok: true, state: s, events: events };
        }
        if (obj.kind === 'solo') {
          var ents = room.soloEntrances || [];
          var ent = null;
          for (var ei = 0; ei < ents.length; ei++) if (ents[ei].scene === obj.scene) ent = ents[ei];
          if (!ent) ent = { scene: obj.scene, requires: obj.requires, lockedText: obj.lockedText };
          if (!ESState.cond(ent.requires, s)) {
            events.push({ type: 'clue', objectId: obj.id, title: obj.name, text: ent.lockedText || ESState.clueText(obj, s) || '现在还进不去。' });
            return { ok: true, state: s, events: events };
          }
          if (s.solo) {
            events.push({ type: 'toast', text: '里面太窄了，一次只能进去一个人。' });
            return { ok: true, state: s, events: events };
          }
          s.solo = { scene: ent.scene, by: actor };
          events.push({ type: 'roomEntered', room: ent.scene, solo: true });
          return { ok: true, state: s, events: events };
        }
        // mechanism / puzzle 装置
        if (obj.puzzle && chapter.puzzles[obj.puzzle]) {
          var p = chapter.puzzles[obj.puzzle];
          if (s.solved[p.id]) {
            events.push({ type: 'clue', objectId: obj.id, title: obj.name, text: ESState.clueText(obj, s) || p.solvedText || '这里已经处理过了。' });
            return { ok: true, state: s, events: events };
          }
          if (!ESState.cond(p.requires, s)) {
            events.push({ type: 'clue', objectId: obj.id, title: obj.name, text: p.lockedText || ESState.clueText(obj, s) || '现在还打不开。' });
            return { ok: true, state: s, events: events };
          }
          if (p.kind === 'item') {
            events.push({ type: 'clue', objectId: obj.id, title: obj.name, text: p.useText || ESState.clueText(obj, s) || '需要合适的道具。' });
            return { ok: true, state: s, events: events };
          }
          events.push({ type: 'openPuzzle', puzzleId: p.id });
          return { ok: true, state: s, events: events };
        }
        events.push({ type: 'clue', objectId: obj.id, title: obj.name, text: ESState.clueText(obj, s) });
        return { ok: true, state: s, events: events };
      }

      case 'useItem': {
        var item = action.item;
        if (s.inventory.indexOf(item) < 0) return fail('背包里没有这件东西。');
        var target = ESState.findObject(chapter, sceneId, action.target);
        if (!target || !ESState.objectVisible(target, s)) return fail('这里没有可以用的地方。');
        var recipes = (chapter.useItems || []).filter(function (r) {
          return r.item === item && r.target === action.target;
        });
        var lockedRecipe = null;
        for (var ri = 0; ri < recipes.length; ri++) {
          var r = recipes[ri];
          if (r.puzzle && s.solved[r.puzzle]) continue;
          if (!ESState.cond(r.requires, s)) { lockedRecipe = r; continue; }
          if (r.puzzle && chapter.puzzles[r.puzzle]) {
            var up = chapter.puzzles[r.puzzle];
            if (!s.solved[up.id]) {
              s.solved[up.id] = true;
              events.push({ type: 'solved', puzzleId: up.id });
              applyEffects(s, up.onSolve, chapter, events);
            }
          }
          applyEffects(s, r.effects, chapter, events);
          if (r.consume) {
            var ci = s.inventory.indexOf(item);
            if (ci >= 0) s.inventory.splice(ci, 1);
          }
          events.push({ type: 'used', item: item, target: action.target });
          return { ok: true, state: s, events: events };
        }
        if (lockedRecipe) return fail(lockedRecipe.lockedText || '现在还不能这么做。');
        return fail(chapter.useFail || '好像用不上。');
      }

      case 'solvePuzzle': {
        var sp = chapter.puzzles[action.puzzle];
        if (!sp) return fail('没有这个谜题。');
        if (s.solved[sp.id]) return fail('已经解开了。');
        s.solved[sp.id] = true;
        events.push({ type: 'solved', puzzleId: sp.id });
        applyEffects(s, sp.onSolve, chapter, events);
        return { ok: true, state: s, events: events };
      }

      case 'puzzleFail': {
        var fp = chapter.puzzles[action.puzzle];
        if (!fp) return fail();
        if (action.penalty !== false) s.stats.wrongCodes = (s.stats.wrongCodes || 0) + 1;
        events.push({ type: 'wrong', puzzleId: fp.id });
        return { ok: true, state: s, events: events };
      }

      case 'hint': {
        var hp = chapter.puzzles[action.puzzle];
        if (!hp || !Array.isArray(hp.hints) || !hp.hints.length) return fail('这里没有提示。');
        if (!ESState.puzzleReachable(chapter, s, hp.id, actor)) return fail('这个机关还没遇到，先四处看看吧。');
        var lv = ESState.hintLevel(s, hp.id);
        if (lv >= hp.hints.length) {
          events.push({ type: 'toast', text: '这已经是最后一条提示了。' });
          return { ok: true, state: s, events: events };
        }
        s.stats.hints[hp.id] = lv + 1;
        events.push({
          type: 'hint',
          puzzleId: hp.id,
          level: lv + 1,
          text: hp.hints[lv],
          title: hp.title || hp.name || ''
        });
        return { ok: true, state: s, events: events };
      }

      case 'enterRoom': {
        var dest = chapter.rooms[action.room];
        if (!dest) return fail('这里过不去。');
        if (dest.access === 'solo') return fail('这里需要单独进入。');
        if (s.solo) return fail('先离开夹道。');
        var cur = chapter.rooms[s.room];
        var exits = cur ? [cur.exit, cur.back].filter(Boolean) : [];
        var matched = null;
        for (var ei = 0; ei < exits.length; ei++) {
          if (exits[ei].to === action.room) { matched = exits[ei]; break; }
        }
        if (action.viaExit) {
          if (!matched) return fail('不能直接去那里。');
          if (!ESState.cond(matched.requires, s)) return fail(matched.lockedText || '门还打不开。');
        } else if (action.viaExit !== false && exits.length && !matched) {
          return fail('不能直接去那里。');
        }
        s.room = action.room;
        s.solo = null;
        s.flags['visited_' + action.room] = true;
        events.push({ type: 'roomEntered', room: action.room });
        return { ok: true, state: s, events: events };
      }

      case 'enterSolo': {
        var entList = (room && room.soloEntrances) || [];
        var found = null;
        for (var k = 0; k < entList.length; k++) if (entList[k].scene === action.scene) found = entList[k];
        if (!found) return fail('这里没有单线通道。');
        if (!ESState.cond(found.requires, s)) return fail(found.lockedText || '现在还进不去。');
        if (s.solo) return fail('里面太窄了，一次只能进去一个人。');
        s.solo = { scene: found.scene, by: actor };
        events.push({ type: 'roomEntered', room: found.scene, solo: true });
        return { ok: true, state: s, events: events };
      }

      case 'leaveSolo': {
        if (!s.solo) return fail('不在夹道里。');
        if (action.actor && action.actor !== 'local' && action.actor !== s.solo.by && !action.force) return fail('只有里面的人能出来。');
        s.solo = null;
        events.push({ type: 'roomEntered', room: s.room });
        return { ok: true, state: s, events: events };
      }

      default:
        return fail('未知操作。');
    }
  }

  ESState.reduce = reduce;

  root.ESState = ESState;
  if (typeof module !== 'undefined' && module.exports) module.exports = ESState;
})(typeof window !== 'undefined' ? window : globalThis);
