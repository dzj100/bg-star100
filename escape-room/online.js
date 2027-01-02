/**
 * online.js — 密室逃脱·纸新娘 联机控制器（window.ESOnline）
 *
 * 依赖：state.js（ESState）、ui.js（ESUI）、app.js（ESApp）、
 *       supabase.min.js、shared/online/{transport,room,sync}.js、net.js。
 *
 * 设计：
 * - 共享状态 = 章节状态机 state；每个玩家 seat i 的 actor 为 's'+i。
 * - 合并策略：flags/solved/taken 取并集，inventory 按章节道具顺序取并集；
 *   room 按 roomSeq 大者，solo 按 soloSeq 大者（活动者离开自动清空）；
 *   stats.startedAt 取最早、hints 逐题取 max、wrongCodes 取 max；ended 优先。
 * - 进入下一房间需全员在门口点击「同意前往」：state.vote = {to, at, votes:{actor:true}}，
 *   全员到齐后由 _finalize 统一执行 enterRoom（各端结果一致）。
 * - 单人夹道同一时间只允许一名玩家进入（solo.by），其余玩家看到占位提示。
 */

(function (global) {
  'use strict';

  var App = null;
  var chapter = null;
  var sync = null;

  var ACTOR = 'local';
  var _playing = false;
  var _endingQueued = false;
  var _leaving = false;
  var _busy = false;
  var _name = '';
  var _prefillCode = '';
  var _trackStarted = false;
  var _trackEnded = false;
  var _netOnline = true;
  var _lastNetToastAt = 0;
  var _waitingSig = '';
  var _draftTimer = null;
  var DRAFT_PUSH_MS = 120;

  var NAME_KEY = 'escape-room-online-name';
  var SESSION_KEY = 'escape-room-online';

  /* ============================================================
     小工具
     ============================================================ */

  function _clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  function _esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function _norm(v) {
    if (v == null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(_norm);
    var out = {};
    Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined) out[k] = _norm(v[k]); });
    return out;
  }

  function _coreSig(st) {
    if (!st) return 'null';
    var s = st.stats || {};
    return JSON.stringify(_norm({
      phase: st.phase,
      room: st.room,
      flags: st.flags || {},
      solved: st.solved || {},
      taken: st.taken || {},
      inventory: (st.inventory || []).slice().sort(),
      hints: s.hints || {},
      wrongCodes: s.wrongCodes || 0,
      startedAt: s.startedAt || 0,
      endedAt: s.endedAt || 0,
      solo: st.solo || null,
      vote: st.vote || null,
      roomSeq: st.roomSeq || 0,
      soloSeq: st.soloSeq || 0,
      puzzle: st.puzzle || null,
      puzzleSeq: st.puzzleSeq || 0,
      result: st.result || null
    }));
  }

  function _seats() {
    if (!sync) return [];
    try { return sync.getSeats() || []; } catch (e) { return []; }
  }

  function _maxPlayers() {
    try {
      if (global.ONLINE_NET && ONLINE_NET.config && ONLINE_NET.config.maxPlayers) {
        return ONLINE_NET.config.maxPlayers;
      }
    } catch (e) {}
    return 6;
  }

  function _activeActors() {
    var seats = _seats();
    if (!seats.length) return ACTOR && ACTOR !== 'local' ? [ACTOR] : [];
    return seats.map(function (s) { return 's' + s.seatIndex; });
  }

  function _seatPlayers() {
    return _seats().map(function (s) { return { name: s.name || ('玩家' + (s.seatIndex + 1)) }; });
  }

  function _seatName(actorId) {
    if (actorId === ACTOR) return '你';
    var m = /^s(\d+)$/.exec(String(actorId || ''));
    if (!m) return actorId === 'local' ? '你' : (actorId || '队友');
    var idx = Number(m[1]);
    var seats = _seats();
    for (var i = 0; i < seats.length; i++) if (seats[i].seatIndex === idx) return seats[i].name || ('玩家' + (idx + 1));
    return '队友';
  }

  function _toast(text, ms) {
    if (global.ESUI && ESUI.toast) ESUI.toast(text, ms);
  }

  function _errText(e, fallback) {
    try {
      if (global.ONLINE_NET && ONLINE_NET.room && typeof ONLINE_NET.room.netErrorText === 'function') {
        var t = ONLINE_NET.room.netErrorText(e, fallback || '操作失败，请重试');
        if (t) return t;
      }
    } catch (err) {}
    return (e && e.message) || fallback || '操作失败，请重试';
  }

  /* ============================================================
     状态合并（sync hook）
     ============================================================ */

  function _mergeBoolMap(a, b) {
    var out = {};
    [a, b].forEach(function (m) {
      if (!m) return;
      Object.keys(m).forEach(function (k) {
        if (m[k]) out[k] = true;
        else if (!(k in out)) out[k] = m[k];
      });
    });
    return out;
  }

  function _mergeStats(l, r) {
    var ls = l.stats || {}, rs = r.stats || {};
    var hints = {};
    [ls.hints || {}, rs.hints || {}].forEach(function (h) {
      Object.keys(h).forEach(function (k) { hints[k] = Math.max(hints[k] || 0, h[k] || 0); });
    });
    var starts = [ls.startedAt, rs.startedAt].filter(function (x) { return typeof x === 'number' && x > 0; });
    var ends = [ls.endedAt, rs.endedAt].filter(function (x) { return typeof x === 'number' && x > 0; });
    return {
      startedAt: starts.length ? Math.min.apply(null, starts) : (ls.startedAt || rs.startedAt || Date.now()),
      endedAt: ends.length ? Math.max.apply(null, ends) : 0,
      hints: hints,
      wrongCodes: Math.max(ls.wrongCodes || 0, rs.wrongCodes || 0)
    };
  }

  function _mergeVote(lv, rv, hostSide) {
    if (!lv && !rv) return null;
    if (!lv) return _clone(rv);
    if (!rv) return _clone(lv);
    if (lv.to && rv.to && lv.to === rv.to) {
      var out = { to: lv.to, at: Math.min(lv.at || 0, rv.at || 0) || lv.at || rv.at || 0, votes: {} };
      [lv.votes || {}, rv.votes || {}].forEach(function (m) {
        Object.keys(m).forEach(function (a) { if (m[a]) out.votes[a] = true; });
      });
      return out;
    }
    // 目标不同：取时间较新的一方，同时间房主优先
    var a = lv.at || 0, b = rv.at || 0;
    if (a === b) return _clone(hostSide === lv ? lv : rv);
    return _clone(a > b ? lv : rv);
  }

  /** 合并背包后剔除已被消耗的道具，避免旧快照把钥匙等复活 */
  function _pruneConsumedInv(out) {
    var inv = out.inventory || [];
    var uses = (chapter && chapter.useItems) || [];
    for (var i = 0; i < uses.length; i++) {
      var u = uses[i];
      if (!u.consume) continue;
      var used = false;
      var markers = (u.effects || []).filter(function (eff) { return eff && (eff.flag || eff.solved); });
      if (markers.length) {
        used = markers.every(function (eff) {
          if (eff.flag) return !!(out.flags && out.flags[eff.flag]);
          return !!(out.solved && out.solved[eff.solved]);
        });
      }
      if (!used && u.puzzle && out.solved && out.solved[u.puzzle]) used = true;
      if (used) {
        var idx = inv.indexOf(u.item);
        if (idx >= 0) inv.splice(idx, 1);
      }
    }
    out.inventory = inv;
  }

  function _stateChapterOk(st) {
    if (!st || typeof st !== 'object') return true;
    var cid = chapter && chapter.id;
    if (!cid) return true;
    if (st.chapterId && st.chapterId !== cid) return false;
    if (st.pending && st.pending.chapterId && st.pending.chapterId !== cid) return false;
    return true;
  }

  function _mergeState(local, remote, ctx) {
    if (!remote) return local;
    if (!local) return _clone(remote);
    ctx = ctx || {};
    var l = local, r = remote;
    var hostSide = ctx.isHost ? l : r;
    var out = _clone(l);

    out.flags = _mergeBoolMap(l.flags, r.flags);
    out.solved = _mergeBoolMap(l.solved, r.solved);
    out.taken = _mergeBoolMap(l.taken, r.taken);

    // inventory：按章节道具定义顺序取并集（各端结果一致）
    var mergedInv = {};
    (l.inventory || []).forEach(function (id) { mergedInv[id] = true; });
    (r.inventory || []).forEach(function (id) { mergedInv[id] = true; });
    var ordered = [];
    if (chapter && chapter.items) {
      Object.keys(chapter.items).forEach(function (id) { if (mergedInv[id]) ordered.push(id); });
    }
    (l.inventory || []).concat(r.inventory || []).forEach(function (id) {
      if (ordered.indexOf(id) < 0 && mergedInv[id]) ordered.push(id);
    });
    out.inventory = ordered;
    _pruneConsumedInv(out);

    out.stats = _mergeStats(l, r);

    // room：roomSeq 大者胜；相等取房主侧
    var lRoomSeq = l.roomSeq || 0, rRoomSeq = r.roomSeq || 0;
    var roomSide;
    if (lRoomSeq === rRoomSeq) {
      if (l.room === r.room) roomSide = hostSide;
      else roomSide = hostSide;
    } else {
      roomSide = lRoomSeq > rRoomSeq ? l : r;
    }
    out.room = roomSide.room;

    // solo：soloSeq 大者胜；相等时：一边有 solo 一边无则取有 solo 的（较新进入），否则房主侧
    var lSoloSeq = l.soloSeq || 0, rSoloSeq = r.soloSeq || 0;
    if (lSoloSeq === rSoloSeq) {
      var lHas = !!l.solo, rHas = !!r.solo;
      if (lHas && !rHas) out.solo = _clone(l.solo);
      else if (!lHas && rHas) out.solo = _clone(r.solo);
      else if (!lHas && !rHas) out.solo = null;
      else out.solo = _clone(hostSide.solo);
    } else {
      out.solo = _clone((lSoloSeq > rSoloSeq ? l : r).solo || null);
    }
    out.soloSeq = Math.max(lSoloSeq, rSoloSeq);
    out.roomSeq = Math.max(lRoomSeq, rRoomSeq);

    // puzzle：观战会话按 puzzleSeq LWW（每次草稿/开始/结束都递增）；同序号并发时确定性收敛
    var lPzSeq = l.puzzleSeq || 0, rPzSeq = r.puzzleSeq || 0;
    if (lPzSeq > rPzSeq) {
      out.puzzle = _clone(l.puzzle || null);
    } else if (rPzSeq > lPzSeq) {
      out.puzzle = _clone(r.puzzle || null);
    } else {
      var lpz = l.puzzle || null, rpz = r.puzzle || null;
      if (!lpz && !rpz) out.puzzle = null;
      else if (lpz && rpz) {
        if (lpz.sid && rpz.sid && lpz.sid === rpz.sid) out.puzzle = _clone(hostSide.puzzle || null);
        else {
          var la = lpz.at || 0, ra = rpz.at || 0;
          if (la !== ra) out.puzzle = _clone(la < ra ? lpz : rpz);
          else out.puzzle = _clone(String(lpz.sid || '') <= String(rpz.sid || '') ? lpz : rpz);
        }
      } else {
        out.puzzle = _clone(hostSide.puzzle || null);
      }
    }
    out.puzzleSeq = Math.max(lPzSeq, rPzSeq);

    // phase / result
    var lEnded = l.phase === 'ended', rEnded = r.phase === 'ended';
    if (lEnded || rEnded) {
      out.phase = 'ended';
      var endSide = lEnded && rEnded ? hostSide : (lEnded ? l : r);
      if (endSide.result) out.result = _clone(endSide.result);
      if (!out.result && out.stats.endedAt) {
        try { out.result = ESState.computeScore(out, chapter, out.stats.endedAt); } catch (e) {}
      }
    } else {
      out.phase = l.phase || r.phase || 'playing';
    }

    // vote：只在同一房间时合并
    if (l.room === r.room) out.vote = _mergeVote(l.vote, r.vote, hostSide);
    else out.vote = null;

    // 同步元数据：采用 rev 更大的一方，便于 SDK 去重/回声过滤
    var lRev = Number(l.rev) || 0, rRev = Number(r.rev) || 0;
    if (rRev > lRev || (rRev === lRev && r._pushId && !l._pushId)) {
      out.rev = r.rev; out._ts = r._ts; out._pushId = r._pushId;
    } else if (l.rev || l._pushId) {
      out.rev = l.rev; out._ts = l._ts; out._pushId = l._pushId;
    }

    return _finalize(out);
  }

  function _roomExits(roomDef) {
    var arr = [];
    if (roomDef && roomDef.exit) arr.push(roomDef.exit);
    if (roomDef && roomDef.back) arr.push(roomDef.back);
    return arr;
  }

  function _exitTo(roomDef, to) {
    var arr = _roomExits(roomDef);
    for (var i = 0; i < arr.length; i++) if (arr[i].to === to) return arr[i];
    return null;
  }

  function _isBackTarget(roomId, to) {
    var roomDef = chapter && chapter.rooms[roomId];
    return !!(roomDef && roomDef.back && roomDef.back.to === to);
  }

  /** 合并/推送后收敛：清掉已离开者的 solo / 失配 vote；全员同意则执行 enterRoom */
  function _finalize(st) {
    if (!st || typeof st !== 'object') return st;
    var active = _activeActors();

    if (st.solo && active.length && active.indexOf(st.solo.by) < 0) {
      st.solo = null;
      st.soloSeq = (st.soloSeq || 0) + 1;
    }

    if (st.puzzle) {
      var pz = st.puzzle;
      var pzBad = false;
      if (!pz.id || !chapter || !chapter.puzzles || !chapter.puzzles[pz.id]) pzBad = true;
      if (st.solved && st.solved[pz.id]) pzBad = true;
      if (st.phase === 'ended') pzBad = true;
      if (pz.room && st.room && pz.room !== st.room) pzBad = true;
      if (active.length && active.indexOf(pz.by) < 0) pzBad = true;
      if (pzBad) {
        st.puzzle = null;
        st.puzzleSeq = (st.puzzleSeq || 0) + 1;
      }
    }

    if (st.phase !== 'ended' && st.vote) {
      var roomDef = chapter && chapter.rooms[st.room];
      var ex = _exitTo(roomDef, st.vote.to);
      if (!ex || ex.soloReturn) {
        st.vote = null;
      } else if (!st.solo && active.length && active.every(function (a) { return st.vote.votes && st.vote.votes[a]; })) {
        var res = ESState.reduce(st, { type: 'enterRoom', room: st.vote.to, viaExit: true, actor: active[0] }, chapter);
        if (res.ok && res.state) {
          var ns = res.state;
          ns.vote = null;
          ns.roomSeq = (st.roomSeq || 0) + 1;
          return _finalize(ns);
        }
        st.vote = null;
      }
    }
    return st;
  }

  function _checkHostDrift(local, remote) {
    if (!local || !remote) return false;
    var l = local, r = remote;
    var ls = l.solved || {}, rs = r.solved || {};
    for (var k in ls) { if (ls[k] && !rs[k]) return true; }
    var lf = l.flags || {}, rf = r.flags || {};
    for (var f in lf) { if (lf[f] && !rf[f]) return true; }
    if ((l.roomSeq || 0) > (r.roomSeq || 0)) return true;
    if ((l.soloSeq || 0) > (r.soloSeq || 0)) return true;
    if ((l.puzzleSeq || 0) > (r.puzzleSeq || 0)) return true;
    if (l.phase === 'ended' && r.phase !== 'ended') return true;
    if (l.vote && r.vote && l.vote.to === r.vote.to) {
      for (var a in (l.vote.votes || {})) { if (l.vote.votes[a] && !(r.vote.votes || {})[a]) return true; }
    }
    return false;
  }

  function _checkOwnMismatch(merged, remote) {
    if (!merged || !remote) return false;
    return _checkHostDrift(merged, remote);
  }

  /* ============================================================
     App.online 桥接
     ============================================================ */

  function _push(st) {
    if (!sync || !sync.getRoomCode()) return Promise.resolve(null);
    return sync.pushState(st).then(function (r) {
      if (r && r.ok && r.state && _playing) {
        var cur = App.getState();
        if (cur) {
          var m = _finalize(_mergeState(cur, r.state, { seat: sync.getSeat(), isHost: sync.isHost() }));
          if (_coreSig(m) !== _coreSig(cur)) _applyMerged(m);
        }
      }
      return r;
    }).catch(function (e) {
      console.warn('[ESOnline] push failed:', e);
      return null;
    });
  }

  function _voteExit(to) {
    var st = App.getState();
    if (!st || st.phase !== 'playing') return;
    if (st.solo) { _toast('先等夹道里的人出来。'); return; }
    var ns = _clone(st);
    var votes = {};
    if (st.vote && st.vote.to === to && st.vote.votes) votes = _clone(st.vote.votes);
    votes[ACTOR] = true;
    ns.vote = { to: to, at: Date.now(), votes: votes };
    var active = _activeActors();
    var all = active.length > 0 && active.every(function (a) { return votes[a]; });
    if (all) {
      var res = ESState.reduce(ns, { type: 'enterRoom', room: to, viaExit: true, actor: ACTOR }, chapter);
      if (!res.ok) {
        ns.vote = null;
        _toast(res.events && res.events[0] && res.events[0].text ? res.events[0].text : '门还打不开。');
        App.handleResult({ ok: true, state: ns, events: [] }, { fromRemote: true });
        _push(ns);
        return;
      }
      var out = res.state;
      out.vote = null;
      out.roomSeq = (st.roomSeq || 0) + 1;
      App.lastExitSig = '';
      App.handleResult({ ok: true, state: out, events: res.events }, { fromRemote: true });
      _push(out);
      return;
    }
    App.lastExitSig = '';
    var voteToast = _isBackTarget(st.room, to) ? '已同意返回，等待队友到门口同意。' : '已同意前往，等待队友到门口同意。';
    App.applyState(ns, [{ type: 'toast', text: voteToast }], { fromRemote: true });
    _push(ns);
  }

  function _cancelDraftTimer() {
    if (_draftTimer) {
      clearTimeout(_draftTimer);
      _draftTimer = null;
    }
  }

  function _scheduleDraftPush() {
    if (_draftTimer) return;
    _draftTimer = setTimeout(function () {
      _draftTimer = null;
      if (!_playing) return;
      var cur = App.getState();
      if (!cur || !cur.puzzle || cur.puzzle.by !== ACTOR) return;
      _push(cur);
    }, DRAFT_PUSH_MS);
  }

  function _sessionKey(ses) {
    return ses && ses.sid ? String(ses.sid) : '';
  }

  function _puzzleDraft(pid, draft) {
    if (!_playing) return;
    var st = App.getState();
    if (!st || st.phase !== 'playing') return;
    if (!st.puzzle || st.puzzle.id !== pid || st.puzzle.by !== ACTOR) return;
    var ns = _clone(st);
    ns.puzzle = _clone(st.puzzle);
    ns.puzzle.draft = draft && typeof draft === 'object' ? _clone(draft) : null;
    ns.puzzleSeq = (st.puzzleSeq || 0) + 1;
    App.applyState(ns, [], { fromRemote: true, quiet: true });
    _scheduleDraftPush();
  }

  function _puzzleCancel(pid) {
    if (!_playing) return;
    var st = App.getState();
    if (!st || st.phase !== 'playing') return;
    if (!st.puzzle || st.puzzle.id !== pid || st.puzzle.by !== ACTOR) return;
    if (st.solved && st.solved[pid]) return;
    var ns = _clone(st);
    ns.puzzle = null;
    ns.puzzleSeq = (st.puzzleSeq || 0) + 1;
    _cancelDraftTimer();
    App.applyState(ns, [], { fromRemote: true, quiet: true });
    _push(ns);
  }

  function _applyLocal(action) {
    if (!_playing) return { ok: false, state: null, events: [] };
    var st = App.getState();
    if (!st) return { ok: false, state: null, events: [] };
    if (action && action.type === 'voteExit') { _voteExit(action.to); return { ok: true, state: App.getState(), events: [] }; }
    if (st.phase !== 'playing') {
      var failRes = { ok: false, state: null, events: [{ type: 'toast', text: '已经结束了。' }] };
      App.handleResult(failRes, { fromRemote: true });
      return failRes;
    }
    var act = Object.assign({}, action, { actor: ACTOR });
    var res = ESState.reduce(st, act, chapter);
    if (!res.ok) { App.handleResult(res, { fromRemote: true }); return res; }

    var ns = res.state;
    var evs = res.events || [];
    var openEv = null;
    var solvedIds = {};
    for (var ei = 0; ei < evs.length; ei++) {
      if (evs[ei] && evs[ei].type === 'openPuzzle') openEv = evs[ei];
      if (evs[ei] && evs[ei].type === 'solved') solvedIds[evs[ei].puzzleId] = true;
    }

    if (openEv) {
      var pid = openEv.puzzleId;
      var curPz = ns.puzzle;
      if (curPz && curPz.id === pid && curPz.by !== ACTOR && !ns.solved[pid]) {
        var title = chapter.puzzles[pid] ? (chapter.puzzles[pid].title || chapter.puzzles[pid].name || '机关') : '机关';
        var occupiedEvs = [
          { type: 'toast', text: _seatName(curPz.by) + ' 正在解「' + title + '」，已为你打开观战。' },
          { type: 'watchPuzzle', session: _clone(curPz), force: true }
        ];
        App.handleResult({ ok: true, state: ns, events: occupiedEvs }, { fromRemote: true });
        return { ok: true, state: ns, events: occupiedEvs };
      }
      var at = Date.now();
      var seq = Math.max(st.puzzleSeq || 0, ns.puzzleSeq || 0) + 1;
      ns.puzzle = {
        id: pid,
        by: ACTOR,
        at: at,
        sid: ACTOR + '@' + at + '@' + seq,
        room: st.room,
        draft: null
      };
      ns.puzzleSeq = seq;
      _cancelDraftTimer();
    } else if (ns.puzzle && solvedIds[ns.puzzle.id]) {
      ns.puzzle = null;
      ns.puzzleSeq = Math.max(st.puzzleSeq || 0, ns.puzzleSeq || 0) + 1;
      _cancelDraftTimer();
    }

    var soloChanged = JSON.stringify(ns.solo || null) !== JSON.stringify(st.solo || null);
    if (soloChanged) ns.soloSeq = (st.soloSeq || 0) + 1;
    if (action.type === 'enterRoom') {
      ns.roomSeq = (st.roomSeq || 0) + 1;
      ns.vote = null;
    }
    if (ns.phase === 'ended') _endingQueued = true;
    App.lastExitSig = '';
    App.handleResult({ ok: true, state: ns, events: evs }, { fromRemote: true });
    _push(ns);
    return res;
  }

  function _decorateExit(info, cur) {
    if (!info || !cur) return info;
    if (cur.ex.soloReturn) {
      info.label = '离开夹道';
      info.hint = '';
      return info;
    }
    if (!cur.unlocked) {
      info.label = cur.label;
      info.hint = '';
      return info;
    }
    var st = App.getState();
    if (st && st.solo) {
      info.enabled = false;
      info.label = cur.label;
      info.hint = '等待 ' + _seatName(st.solo.by) + ' 从夹道返回…';
      return info;
    }
    var active = _activeActors();
    var total = Math.max(1, active.length);
    var votes = (st && st.vote && st.vote.to === cur.to && st.vote.votes) || {};
    var n = active.filter(function (a) { return !!votes[a]; }).length;
    var voted = !!votes[ACTOR];
    var isBack = !!cur.ex.back;
    info.enabled = true;
    info.label = voted ? ('已同意 · 等待队友（' + n + '/' + total + '）') : ((isBack ? '同意返回' : '同意前往') + '（' + n + '/' + total + '）');
    info.hint = voted ? '已同意，等待其他队友到门口同意。' : (isBack ? '全员到齐并同意后才会返回上一处。' : '全员到齐并同意后才会进入下一处。');
    return info;
  }

  function _handleExitClick(cur) {
    if (!cur || !cur.inZone) return;
    if (cur.ex.soloReturn) { App.doExit(); return; }
    if (!cur.unlocked) { _toast(cur.lockedText); return; }
    var st = App.getState();
    if (!st || st.phase !== 'playing') return;
    if (st.solo) { _toast('等待 ' + _seatName(st.solo.by) + ' 从夹道返回。'); return; }
    if (st.vote && st.vote.to === cur.to && st.vote.votes && st.vote.votes[ACTOR]) {
      _toast('已同意，等待其他队友到门口同意。');
      return;
    }
    _voteExit(cur.to);
  }

  function _enterHintsFor(state) {
    // 新房间/新阶段 UI 刷新（房间名/出口/物品栏）
    App.lastExitSig = '';
  }

  function _applyMerged(fin) {
    var prev = App.getState();
    var evs = [];
    var seenCut = {};
    function addCutscene(id) {
      if (!id || seenCut[id]) return;
      seenCut[id] = true;
      evs.push({ type: 'cutscene', id: id });
    }

    // 观战会话结束或切换：先收起旧弹窗/本地编辑器，再按差集展示结果
    var prevPz = prev && prev.puzzle ? prev.puzzle : null;
    var nextPz = fin && fin.puzzle ? fin.puzzle : null;
    if (prevPz && (!nextPz || _sessionKey(nextPz) !== _sessionKey(prevPz))) {
      evs.push({ type: 'watchClose', key: _sessionKey(prevPz) });
      if (prevPz.by === ACTOR) evs.push({ type: 'puzzleLost', pid: prevPz.id });
    }

    // 结果优先：按 solved 差集触发解谜提示、谜题过场与附带 toast（道具由背包差集触发）
    if (prev && chapter && chapter.puzzles) {
      Object.keys(chapter.puzzles).forEach(function (pid) {
        if (!(fin.solved && fin.solved[pid]) || (prev.solved && prev.solved[pid])) return;
        var p = chapter.puzzles[pid];
        evs.push({ type: 'solved', puzzleId: pid });
        (p.onSolve || []).forEach(function (eff) {
          if (!eff) return;
          if (eff.cutscene) addCutscene(eff.cutscene);
          if (eff.toast) evs.push({ type: 'toast', text: eff.toast });
        });
      });
    }

    if (nextPz && !(fin.solved && fin.solved[nextPz.id])) {
      evs.push({ type: 'watchPuzzle', session: _clone(nextPz) });
    }

    if (prev && fin.phase === 'playing' && prev.room !== fin.room) {
      evs.push({ type: 'toast', text: _isBackTarget(prev.room, fin.room) ? '全员同意，返回上一处。' : '全员同意，前往下一处。' });
      _enterHintsFor(fin);
    }
    if (prev && prev.inventory) {
      (fin.inventory || []).forEach(function (id) {
        if (prev.inventory.indexOf(id) < 0) {
          var it = chapter && chapter.items ? chapter.items[id] : null;
          evs.push({ type: 'gain', item: id, name: it ? it.name : id });
        }
      });
    }
    if (fin.phase === 'ended' && !_endingQueued) {
      _endingQueued = true;
      addCutscene('ending');
      evs.push({ type: 'ending', result: fin.result || ESState.computeScore(fin, chapter) });
      _noteEnd(fin);
    }
    var prevRoom = prev && prev.room;
    App.applyState(fin, evs, { fromRemote: true });
    if (prevRoom !== fin.room) _enterHintsFor(fin);
    _refreshSeats();
  }

  function _refreshSeats() {
    if (_playing && global.ESUI && ESUI.setPlayers) ESUI.setPlayers(_seatPlayers());
  }

  /* ============================================================
     埋点
     ============================================================ */

  function _noteStart(state) {
    if (_trackStarted || !sync.isHost()) return;
    _trackStarted = true;
    _trackEnded = false;
    try {
      var n = _seats().length || 1;
      if (global.BG && typeof BG.onlineStart === 'function') BG.onlineStart(n);
    } catch (e) {}
  }

  function _noteEnd(state) {
    _noteEndIfHost(state && state.phase === 'ended' ? 'win' : 'left');
  }

  function _noteEndIfHost(reason) {
    if (_trackEnded || !sync.isHost()) return;
    _trackEnded = true;
    try { if (global.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(reason); } catch (e) {}
  }

  /* ============================================================
     对局启动 / 远端状态
     ============================================================ */

  function _ensureStarted(state) {
    if (_playing || !state) return;
    if (!_stateChapterOk(state)) {
      console.warn('[ESOnline] skip start: chapter mismatch', state.chapterId, chapter && chapter.id);
      return;
    }
    _playing = true;
    _endingQueued = state.phase === 'ended';
    _cancelDraftTimer();
    _trackStarted = false;
    _trackEnded = false;
    var seat = sync.getSeat();
    ACTOR = 's' + (seat == null ? 0 : seat);
    App.selectedItem = null;
    App.startWithState(state, { actor: ACTOR, showIntro: true });
    _refreshSeats();
    _noteStart(state);
  }

  function _onState(merged, meta) {
    if (meta && meta.status === 'waiting') return;
    if (!merged || !merged.phase) return;
    if (!_stateChapterOk(merged)) return;
    var fin = _finalize(_clone(merged));
    var changed = _coreSig(fin) !== _coreSig(merged);
    if (!_playing) {
      // 等 startGame 的 onPushApplied 处理房主自身，避免重复 startWithState
      if (sync.getStatus() === 'waiting') return;
      _ensureStarted(fin);
      if (changed) _push(fin);
      return;
    }
    var cur = App.getState();
    if (!cur || _coreSig(cur) === _coreSig(fin)) {
      // 内容一致：仅同步元数据（rev/_pushId）即可，无需重渲染
      if (changed) _push(fin);
      return;
    }
    _applyMerged(fin);
    if (changed) _push(fin);
  }

  /* ============================================================
     房间 / 座位（创建、加入、恢复、离开）
     ============================================================ */

  function _cleanName(raw) {
    var s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    return Array.from(s).slice(0, 12).join('');
  }

  function _makeWaitingState(pending, rev, seat) {
    return sync.stamp({ schema: 1, chapterId: chapter.id, pending: { chapterId: chapter.id } }, rev, { waiting: true, seat: seat });
  }

  function _getPending(state) {
    return { chapterId: chapter.id };
  }
  function _normalizePending(cur, patch) {
    return { chapterId: chapter.id };
  }

  function _saveName(name) {
    _name = name || '';
    try { if (_name) localStorage.setItem(NAME_KEY, _name); } catch (e) {}
  }
  function _loadName() {
    try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; }
  }

  /** 把当前章节与房间号写回 URL（history.replaceState），保证中途刷新/分享仍能回到正确章节 */
  function _syncUrl() {
    try {
      if (!chapter || !chapter.id) return;
      var url = new URL(global.location.href);
      url.searchParams.set('chapter', chapter.id);
      var code = (sync && sync.getRoomCode && sync.getRoomCode()) || '';
      if (code) url.searchParams.set('room', String(code));
      else url.searchParams.delete('room');
      global.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {}
  }

  async function createRoom(opts) {
    opts = opts || {};
    var name = _cleanName(opts.name);
    if (!name) throw new Error('请输入 1~12 字的昵称');
    _saveName(name);
    var waitingState = _makeWaitingState({ chapterId: chapter.id }, 1, 0);
    var code = await ONLINE_NET.room.createRoom(name, waitingState, 'waiting');
    var row = {
      id: ONLINE_NET.room.fullId(code),
      host_name: name,
      status: 'waiting',
      seats: [{ name: name, seatIndex: 0 }],
      state: waitingState
    };
    sync.enterRoom({ code: code, seat: 0, isHost: true, name: name, status: 'waiting', row: row, initial: 'waiting' });
    _syncUrl();
    return { code: code, seat: 0 };
  }

  async function joinRoom(opts) {
    opts = opts || {};
    var code = String(opts.code == null ? '' : opts.code).trim();
    if (!/^\d{4}$/.test(code)) throw new Error('请输入 4 位房间号');
    var name = _cleanName(opts.name);
    if (!name) throw new Error('请输入 1~12 字的昵称');
    _saveName(name);
    var res = await ONLINE_NET.room.joinRoom(code, name);
    var row = res.room || {};
    var status = row.status === 'playing' ? 'playing' : (row.status === 'finished' ? 'finished' : 'waiting');
    sync.enterRoom({
      code: code,
      seat: res.seatIndex,
      isHost: false,
      name: name,
      status: status,
      row: row,
      initial: status === 'waiting' ? 'waiting' : (row.state ? 'apply' : 'none')
    });
    _syncUrl();
    return { seat: res.seatIndex };
  }

  function _leaveRoom() {
    if (!sync || !sync.getRoomCode()) return Promise.resolve();
    if (_leaving) return Promise.resolve();
    _leaving = true;
    if (_playing && sync.isHost()) _noteEndIfHost('left');
    return sync.leave().catch(function (e) {
      console.warn('[ESOnline] leave failed:', e);
      _leaving = false;
    });
  }

  function _leaveIfNeeded() {
    if (sync && sync.getRoomCode()) _leaveRoom();
  }

  /* ============================================================
     落地页 UI（#es-online-box）
     ============================================================ */

  function _onlineBox() {
    if (global.ESUI && ESUI.getOnlineBox) return ESUI.getOnlineBox();
    return document.getElementById('es-online-box');
  }

  function _viewSig(view) {
    return [
      view.code, view.seat, view.isHost ? 1 : 0, view.status, view.hostName,
      view.seats.map(function (s) { return s.seatIndex + ':' + s.name; }).join(',')
    ].join('|');
  }

  function _getRoomView() {
    if (!sync || !sync.getRoomCode()) return null;
    var seats = _seats();
    var hostSeat = seats.filter(function (s) { return s.seatIndex === 0; })[0];
    return {
      code: sync.getRoomCode(),
      seat: sync.getSeat(),
      isHost: sync.isHost(),
      status: sync.getStatus(),
      hostName: hostSeat ? hostSeat.name : '',
      seats: seats,
      canStart: !!sync.isHost() && sync.getStatus() === 'waiting'
    };
  }

  function _renderForm(box) {
    if (!box) return;
    _waitingSig = '';
    var savedName = _name || _loadName();
    box.innerHTML =
      '<div class="es-online-box">' +
        '<div class="es-online-title">👥 联机共同探索 · 1~' + _maxPlayers() + ' 人</div>' +
        '<div class="es-online-row">' +
          '<input class="es-input" id="es-on-name" maxlength="12" autocomplete="off" placeholder="你的昵称" value="' + _esc(savedName) + '">' +
        '</div>' +
        '<div class="es-online-row">' +
          '<input class="es-input" id="es-on-code" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="4 位房间号" value="' + _esc(_prefillCode) + '">' +
        '</div>' +
        '<div class="es-online-row two">' +
          '<button class="es-btn primary small" type="button" data-onact="create">创建房间</button>' +
          '<button class="es-btn ghost small" type="button" data-onact="join">加入房间</button>' +
        '</div>' +
        '<div class="es-err" id="es-on-err"></div>' +
        '<div class="es-online-tip">全员到门口都点击「同意前往」才会进入下一处；单人夹道同一时间只进一人。</div>' +
      '</div>';
    var bCreate = box.querySelector('[data-onact="create"]');
    var bJoin = box.querySelector('[data-onact="join"]');
    if (bCreate) bCreate.addEventListener('click', function () { _uiCreate(box); });
    if (bJoin) bJoin.addEventListener('click', function () { _uiJoin(box); });
  }

  function _renderWaiting(box) {
    if (!box) return;
    var view = _getRoomView();
    if (!view) { _renderForm(box); return; }
    var sig = _viewSig(view);
    if (sig === _waitingSig && box.querySelector('.es-on-waiting')) return;
    _waitingSig = sig;
    var maxPlayers = _maxPlayers();
    var seatsHtml = '';
    for (var i = 0; i < maxPlayers; i++) {
      var s = view.seats.filter(function (x) { return x.seatIndex === i; })[0];
      if (s) seatsHtml += '<span class="es-seat">' + (i === 0 ? '👑 ' : '') + _esc(s.name) + '</span>';
      else seatsHtml += '<span class="es-seat empty">空位</span>';
    }
    var html =
      '<div class="es-online-box es-on-waiting">' +
        '<div class="es-online-title">等待室 · ' + view.seats.length + '/' + maxPlayers + ' 人</div>' +
        '<div class="es-room-code">' + _esc(view.code) + '</div>' +
        '<div class="es-online-tip">把 4 位房间号告诉同伴，输入房间号即可加入</div>' +
        '<div class="es-seats">' + seatsHtml + '</div>';
    if (view.isHost) {
      html += '<div class="es-online-row"><button class="es-btn primary small" type="button" data-onact="start">开始探索</button>' +
        '<button class="es-btn ghost small" type="button" data-onact="leave-online">离开房间</button></div>';
      html += '<div class="es-err" id="es-on-err"></div>';
    } else {
      html += '<div class="es-online-tip">等待房主开始探索…</div>' +
        '<div class="es-online-row"><button class="es-btn ghost small" type="button" data-onact="leave-online">离开房间</button></div>';
    }
    html += '</div>';
    box.innerHTML = html;
    var bStart = box.querySelector('[data-onact="start"]');
    var bLeave = box.querySelector('[data-onact="leave-online"]');
    if (bStart) bStart.addEventListener('click', function () { _uiStart(box, bStart); });
    if (bLeave) bLeave.addEventListener('click', function () { _leaveRoom(); });
  }

  function _setErr(box, msg) {
    var e = box && (box.querySelector('#es-on-err') || document.getElementById('es-on-err'));
    if (e) e.textContent = msg || '';
  }

  function _uiCreate(box) {
    if (_busy) return;
    var nameEl = box.querySelector('#es-on-name');
    var name = _cleanName(nameEl ? nameEl.value : '');
    if (!name) { _setErr(box, '请输入 1~12 字的昵称'); return; }
    _busy = true;
    _setErr(box, '');
    createRoom({ name: name }).then(function () {
      _busy = false;
    }).catch(function (e) {
      _busy = false;
      _setErr(box, _errText(e, '创建房间失败，请重试'));
    });
  }

  function _uiJoin(box) {
    if (_busy) return;
    var nameEl = box.querySelector('#es-on-name');
    var codeEl = box.querySelector('#es-on-code');
    var name = _cleanName(nameEl ? nameEl.value : '');
    var code = String(codeEl ? codeEl.value : '').replace(/\D/g, '');
    if (!name) { _setErr(box, '请输入 1~12 字的昵称'); return; }
    if (!/^\d{4}$/.test(code)) { _setErr(box, '请输入 4 位房间号'); return; }
    _prefillCode = code;
    _busy = true;
    _setErr(box, '');
    joinRoom({ code: code, name: name }).then(function () {
      _busy = false;
    }).catch(function (e) {
      _busy = false;
      _setErr(box, _errText(e, '加入房间失败，请检查房间号'));
    });
  }

  function _uiStart(box, btn) {
    if (!sync.isHost()) return;
    if (btn) btn.disabled = true;
    var s = ESState.newState(chapter, { startedAt: Date.now() });
    s.flags['visited_' + chapter.startRoom] = true;
    s.roomSeq = 1;
    s.soloSeq = 0;
    s.vote = null;
    sync.startGame(s).then(function (ok) {
      if (!ok) {
        if (btn) btn.disabled = false;
        _setErr(box, '开局失败，请重试');
      }
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      _setErr(box, _errText(e, '开局失败，请重试'));
    });
  }

  function refreshLanding() {
    var box = _onlineBox();
    if (!box) return;
    if (sync && sync.getRoomCode()) _syncUrl();
    if (sync && sync.getRoomCode() && sync.getStatus() === 'waiting' && !_playing) {
      _renderWaiting(box);
    } else {
      _renderForm(box);
    }
  }

  /* ============================================================
     同步控制器 hooks
     ============================================================ */

  function _buildSync() {
    sync = OnlineSDK.createSyncController({
      roomClient: ONLINE_NET.room,
      sessionKey: SESSION_KEY,
      logTag: '[ESOnline]',
      pollMs: 2500,
      resubMs: 2000,
      retryMs: [200, 500, 1000],
      staleTsMs: 3000,
      waitingDebounceMs: 160,
      hooks: {
        getState: function () { return _playing ? App.getState() : null; },
        canRestoreRow: function (row) { return _stateChapterOk(row && row.state); },
        mergeState: _mergeState,
        mergeWaiting: function (local) { return local; },
        beforeWaitingPush: function (last, remote, ctx) {
          if (ctx.isHost && !last.phase && remote && remote.phase) return { ok: false, state: remote };
          return null;
        },
        statusFor: function (state) {
          if (!state || !state.phase) return 'waiting';
          return state.phase === 'ended' ? 'finished' : 'playing';
        },
        checkHostDrift: _checkHostDrift,
        checkOwnMismatch: _checkOwnMismatch,
        onSetup: function (info) {
          _waitingSig = '';
          _name = info.name || _name;
          _playing = false;
          _endingQueued = false;
          _leaving = false;
          _trackStarted = false;
          _trackEnded = false;
          ACTOR = 's' + (info.seat == null ? 0 : info.seat);
        },
        onWaiting: function (row) {
          if (!row) return;
          if (!_playing) {
            var box = _onlineBox();
            if (box) _renderWaiting(box);
          }
        },
        onWaitingSaved: function () {
          var box = _onlineBox();
          if (box && !_playing) _renderWaiting(box);
        },
        onState: _onState,
        onClosed: _onClosed,
        onNet: function (online, silent) {
          _netOnline = !!online;
          if (!online && !silent) {
            var now = Date.now();
            if (now - _lastNetToastAt > 6000) {
              _lastNetToastAt = now;
              _toast('网络不稳定，正在重连…', 2500);
            }
          }
        },
        onSeatLeft: function (info) {
          if (_playing) {
            var st = App.getState();
            if (st) {
              if (sync.isHost()) {
                var ns = _finalize(_clone(st));
                if (_coreSig(ns) !== _coreSig(st)) {
                  _applyMerged(ns);
                  _push(ns);
                }
              }
              _refreshSeats();
            }
          }
          _toast((info && info.name ? info.name : '一名队友') + ' 离开了房间。', 2600);
        },
        onPushApplied: function (state, status) {
          if (status === 'playing' && state && state.phase && !_playing) _ensureStarted(state);
          if (state && state.phase === 'ended') _endingQueued = true;
        },
        onStarted: function () {
          _waitingSig = '';
        },
        onBeforeLeave: function (ctx) {
          if (ctx && ctx.wasHost && ctx.status === 'playing') _noteEndIfHost('left');
        },
        makeClosedFallbackState: function () {
          return { schema: 1, chapterId: chapter.id, pending: { chapterId: chapter.id } };
        },
        onTeardown: function () {
          _waitingSig = '';
        },
        getPending: _getPending,
        normalizePending: _normalizePending,
        makeWaitingState: _makeWaitingState
      }
    });
  }

  function _onClosed(reason) {
    _playing = false;
    _endingQueued = false;
    _leaving = false;
    _busy = false;
    _cancelDraftTimer();
    _trackStarted = false;
    _trackEnded = false;
    _waitingSig = '';
    ACTOR = 'local';
    if (App) App.actor = 'local';
    _prefillCode = '';
    if (App && App.toLanding) {
      try { App.toLanding(); } catch (e) {}
    } else {
      refreshLanding();
    }
    if (reason && reason !== 'left') {
      _toast(reason === 'host-left' ? '房主已离开，房间已关闭。' : '房间已关闭。', 3000);
    }
  }

  /* ============================================================
     初始化
     ============================================================ */

  function init(app) {
    App = app;
    chapter = App.chapter;
    App.online = {
      active: function () { return _playing; },
      dispatchLocal: _applyLocal,
      decorateExit: _decorateExit,
      handleExitClick: _handleExitClick,
      seatName: _seatName,
      puzzleDraft: _puzzleDraft,
      puzzleCancel: _puzzleCancel,
      leaveIfNeeded: _leaveIfNeeded
    };

    try {
      var qs = new URLSearchParams(global.location ? global.location.search : '');
      var r = qs.get('room');
      if (r && /^\d{4}$/.test(r.trim())) _prefillCode = r.trim();
    } catch (e) {}

    if (!global.ONLINE_NET || !global.OnlineSDK || typeof OnlineSDK.createSyncController !== 'function') {
      console.warn('[ESOnline] online SDK unavailable (offline mode)');
      var box0 = _onlineBox();
      if (box0) box0.innerHTML = '<div class="es-err">联机组件未加载，当前仅支持单人探索。</div>';
      return;
    }

    _buildSync();
    refreshLanding();

    Promise.resolve(sync.tryRestore()).then(function (ok) {
      if (!ok) refreshLanding();
    }).catch(function (e) {
      console.warn('[ESOnline] restore failed:', e);
      refreshLanding();
    });
  }

  global.ESOnline = {
    init: init,
    refreshLanding: refreshLanding,
    createRoom: createRoom,
    joinRoom: joinRoom,
    leave: _leaveRoom,
    getRoomView: _getRoomView,
    getSeats: _seats,
    isHost: function () { return !!(sync && sync.isHost()); },
    isPlaying: function () { return _playing; },
    isActive: function () { return _playing; },
    getActor: function () { return ACTOR; }
  };
})(window);
