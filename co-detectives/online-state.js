/* 合议侦探 · 联机状态模型（纯逻辑，可在浏览器与 Node 中共用）
 * 负责：座位/身份分配、全员确认式换场、并发合并、共享动态、结案冻结。
 */
(function (root) {
  'use strict';

  const SCHEMA = 1;
  const FEED_MAX = 40;
  const ROLE_SETS = {
    1: [['inspector', 'forensic', 'expert', 'reporter']],
    2: [['inspector', 'forensic'], ['expert', 'reporter']],
    3: [['inspector'], ['forensic', 'reporter'], ['expert']],
    4: [['inspector'], ['forensic'], ['expert'], ['reporter']]
  };

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function cloneMap(v) { return isObj(v) ? clone(v) : {}; }
  function str(v) { return v == null ? '' : String(v); }

  function resolveG(G) {
    return G || root.CDG || null;
  }

  function rolesForCount(n) {
    const key = Math.max(1, Math.min(4, Number(n) || 1));
    return (ROLE_SETS[key] || ROLE_SETS[1]).map(function (arr) { return arr.slice(); });
  }

  function shuffledSets(n, rng) {
    const sets = rolesForCount(n);
    const rand = typeof rng === 'function' ? rng : Math.random;
    for (let i = 0; i < sets.length - 1; i++) {
      const j = i + Math.floor(rand() * (sets.length - i));
      const tmp = sets[i];
      sets[i] = sets[j];
      sets[j] = tmp;
    }
    return sets;
  }

  function rosterFromSeats(seats, rng) {
    const arr = (Array.isArray(seats) ? seats : [])
      .filter(function (s) { return s && typeof s.seatIndex === 'number'; })
      .sort(function (a, b) { return a.seatIndex - b.seatIndex; });
    const sets = shuffledSets(Math.max(1, arr.length), rng);
    const roster = {};
    if (!arr.length) {
      roster['0'] = { seat: 0, name: '', roles: sets[0] };
      return roster;
    }
    arr.forEach(function (s, i) {
      roster[String(s.seatIndex)] = {
        seat: s.seatIndex,
        name: s.name || '',
        roles: (sets[i] || sets[sets.length - 1] || []).slice()
      };
    });
    return roster;
  }

  function createOnlineState(cd, G, seats, rng) {
    const engine = resolveG(G);
    const state = engine.createState(cd);
    state.online = {
      schema: SCHEMA,
      startedAt: Date.now(),
      roster: rosterFromSeats(seats, rng),
      departed: {},
      moveSeq: 0,
      proposals: {},
      feed: [],
      reportMeta: {},
      closedAt: 0,
      closedBy: null
    };
    return state;
  }

  function ensureOnline(state) {
    if (!state.online || typeof state.online !== 'object') {
      state.online = {
        schema: SCHEMA, startedAt: 0, roster: {}, departed: {},
        moveSeq: 0, proposals: {}, feed: [], reportMeta: {}, closedAt: 0, closedBy: null
      };
    }
    const o = state.online;
    if (!isObj(o.roster)) o.roster = {};
    if (!isObj(o.departed)) o.departed = {};
    if (!isObj(o.proposals)) o.proposals = {};
    if (!Array.isArray(o.feed)) o.feed = [];
    if (!isObj(o.reportMeta)) o.reportMeta = {};
    if (typeof o.moveSeq !== 'number' || !isFinite(o.moveSeq)) o.moveSeq = 0;
    return o;
  }

  function activeSeatIndexes(state) {
    const o = ensureOnline(state);
    const keys = Object.keys(o.roster)
      .map(function (k) { return Number(k); })
      .filter(function (n) { return isFinite(n); })
      .sort(function (a, b) { return a - b; });
    const active = keys.filter(function (n) { return !o.departed[String(n)]; });
    return active;
  }

  function rolesForSeat(state, seat) {
    const o = ensureOnline(state);
    const out = [];
    const add = function (arr) {
      (Array.isArray(arr) ? arr : []).forEach(function (r) {
        if (r && out.indexOf(r) < 0) out.push(r);
      });
    };
    const own = o.roster[String(seat)];
    if (own) add(own.roles);
    Object.keys(o.roster).forEach(function (k) {
      if (k === String(seat)) return;
      if (o.departed[k]) add(o.roster[k].roles);
    });
    return out;
  }

  function seatName(state, seat) {
    const o = ensureOnline(state);
    const rec = o.roster[String(seat)];
    return rec && rec.name ? rec.name : ('成员 ' + (Number(seat) + 1));
  }

  function appendFeed(state, entry) {
    const o = ensureOnline(state);
    const at = Number(entry && entry.at) || Date.now();
    const id = (entry && entry.id) || ('f-' + at.toString(36) + '-' + (entry.seat == null ? 'x' : entry.seat) + '-' + Math.random().toString(36).slice(2, 7));
    if (o.feed.some(function (x) { return x && x.id === id; })) return null;
    const rec = {
      id: id,
      at: at,
      seat: entry.seat == null ? -1 : entry.seat,
      name: str(entry.name),
      kind: str(entry.kind || 'info'),
      text: str(entry.text),
      clock: entry.clock == null ? null : Number(entry.clock)
    };
    o.feed.push(rec);
    if (o.feed.length > FEED_MAX * 2) trimFeed(o);
    return rec;
  }

  function compareFeed(a, b) {
    const at = (Number(a && a.at) || 0) - (Number(b && b.at) || 0);
    if (at !== 0) return at;
    return str(a && a.id).localeCompare(str(b && b.id));
  }

  function trimFeed(o) {
    o.feed.sort(compareFeed);
    if (o.feed.length > FEED_MAX) o.feed = o.feed.slice(o.feed.length - FEED_MAX);
  }

  /* ---------- 换场共识（提议 + 全员确认） ---------- */

  function activeProposal(state) {
    ensureOnline(state);
    const list = Object.keys(state.online.proposals)
      .map(function (k) { return state.online.proposals[k]; })
      .filter(function (p) {
        return p && !p.done && !p.cancelled && p.from === state.location;
      })
      .sort(function (a, b) {
        const at = (Number(a.at) || 0) - (Number(b.at) || 0);
        if (at !== 0) return at;
        const by = (Number(a.by) || 0) - (Number(b.by) || 0);
        if (by !== 0) return by;
        return str(a.id).localeCompare(str(b.id));
      });
    return list[0] || null;
  }

  function proposalConfirmCount(state, prop) {
    const active = activeSeatIndexes(state);
    const c = prop && isObj(prop.confirms) ? prop.confirms : {};
    let n = 0;
    active.forEach(function (seat) { if (c[String(seat)]) n++; });
    return { confirmed: n, total: active.length };
  }

  function allConfirmed(state, prop) {
    if (!prop || !isObj(prop.confirms)) return false;
    const active = activeSeatIndexes(state);
    if (!active.length) return false;
    return active.every(function (seat) { return !!prop.confirms[String(seat)]; });
  }

  function resolveMoves(state, cd, G) {
    const engine = resolveG(G);
    const o = ensureOnline(state);
    const result = { committed: null, from: null, to: null, location: null, moveResult: null };
    if (!engine || !state || state.phase !== 'investigate') return result;

    const byId = Object.keys(o.proposals).map(function (k) { return o.proposals[k]; });
    const candidates = byId.filter(function (p) {
      return p && !p.done && !p.cancelled && p.from === state.location && allConfirmed(state, p);
    }).sort(function (a, b) {
      const at = (Number(a.at) || 0) - (Number(b.at) || 0);
      if (at !== 0) return at;
      const by = (Number(a.by) || 0) - (Number(b.by) || 0);
      if (by !== 0) return by;
      return str(a.id).localeCompare(str(b.id));
    });
    if (!candidates.length) return result;

    const prop = candidates[0];
    const toLoc = engine.getLocation(cd, prop.to);
    if (!toLoc || prop.to === state.location) {
      prop.done = true;
      return result;
    }
    const from = state.location;
    const mv = engine.moveTo(state, cd, prop.to);
    if (!mv.ok) {
      prop.cancelled = { seat: -1, at: Number(prop.at) || 0 };
      return result;
    }

    prop.done = true;
    o.moveSeq = (Number(o.moveSeq) || 0) + 1;
    // 同一地点并发产生的其他提议作废，避免以后回到该地点时重新冒出
    Object.keys(o.proposals).forEach(function (k) {
      const other = o.proposals[k];
      if (!other || other.id === prop.id) return;
      if (!other.done && !other.cancelled && other.from === from) {
        other.cancelled = { seat: -1, at: Number(prop.at) || 0 };
      }
    });
    const actor = prop.byName || seatName(state, prop.by);
    appendFeed(state, {
      id: 'move-done:' + prop.id,
      at: (Number(prop.at) || 0) + 1,
      seat: prop.by,
      name: actor,
      kind: 'moved',
      text: '全员确认，进入「' + toLoc.name + '」',
      clock: engine.getClock(state)
    });
    result.committed = prop;
    result.from = from;
    result.to = prop.to;
    result.location = toLoc;
    result.moveResult = mv;
    return result;
  }

  function proposeMove(state, cd, ctx, to, G) {
    const engine = resolveG(G);
    const c = ctx || {};
    const o = ensureOnline(state);
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const loc = engine && engine.getLocation(cd, to);
    if (!loc) return { ok: false, error: '地点不存在' };
    if (to === state.location) return { ok: false, error: '已在当前地点' };
    if (engine && typeof engine.moveTo === 'function') {
      const probe = clone(state);
      const check = engine.moveTo(probe, cd, to);
      if (!check.ok) {
        if (check.locked) {
          const locked = {
            ok: false, locked: true, door: check.door, doorId: check.doorId,
            message: check.message || (loc.name + '尚未解锁')
          };
          if (check.roomLock) {
            locked.roomLock = true;
            locked.lockInfo = check.roomLock;
          }
          return locked;
        }
        if (check.timeout) return { ok: false, error: check.error || '供氧耗尽', timeout: true };
        return { ok: false, error: check.error || '无法前往' };
      }
    }
    const cur = activeProposal(state);
    if (cur) {
      const target = engine.getLocation(cd, cur.to);
      return { ok: false, error: '已有前往「' + (target ? target.name : cur.to) + '」的提议，请先确认或等待撤销' };
    }
    const now = Number(c.at) || Date.now();
    const prop = {
      id: 'p-' + c.seat + '-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      from: state.location,
      to: to,
      by: c.seat,
      byName: str(c.name) || seatName(state, c.seat),
      at: now,
      confirms: {},
      cancelled: null,
      done: false
    };
    prop.confirms[String(c.seat)] = true;
    o.proposals[prop.id] = prop;
    appendFeed(state, {
      id: prop.id,
      at: now,
      seat: c.seat,
      name: prop.byName,
      kind: 'propose',
      text: '提议前往「' + loc.name + '」，等待全员确认',
      clock: engine.getClock(state)
    });
    const resolved = resolveMoves(state, cd, engine);
    return {
      ok: true, proposal: prop, committed: resolved.committed,
      transition: resolved.committed ? { from: resolved.from, to: resolved.to, location: resolved.location } : null
    };
  }

  function confirmMove(state, cd, ctx, G) {
    const engine = resolveG(G);
    const c = ctx || {};
    const o = ensureOnline(state);
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const prop = activeProposal(state);
    if (!prop) return { ok: false, error: '当前没有待确认的换场提议' };
    const key = String(c.seat);
    if (prop.confirms && prop.confirms[key]) {
      return { ok: true, already: true, proposal: prop, committed: null, transition: null };
    }
    prop.confirms = isObj(prop.confirms) ? prop.confirms : {};
    prop.confirms[key] = true;
    const loc = engine.getLocation(cd, prop.to);
    appendFeed(state, {
      id: 'confirm:' + prop.id + ':' + c.seat,
      at: Number(c.at) || Date.now(),
      seat: c.seat,
      name: str(c.name) || seatName(state, c.seat),
      kind: 'confirm',
      text: '确认前往「' + (loc ? loc.name : prop.to) + '」',
      clock: engine.getClock(state)
    });
    const resolved = resolveMoves(state, cd, engine);
    return {
      ok: true, already: false, proposal: prop, committed: resolved.committed,
      transition: resolved.committed ? { from: resolved.from, to: resolved.to, location: resolved.location } : null
    };
  }

  function cancelMove(state, cd, ctx, G) {
    const engine = resolveG(G);
    const c = ctx || {};
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const prop = activeProposal(state);
    if (!prop) return { ok: false, error: '当前没有待确认的换场提议' };
    if (Number(prop.by) !== Number(c.seat)) return { ok: false, error: '只有提议者可以撤销' };
    prop.cancelled = { seat: c.seat, at: Number(c.at) || Date.now() };
    const loc = engine.getLocation(cd, prop.to);
    appendFeed(state, {
      id: 'cancel:' + prop.id,
      at: Number(c.at) || Date.now(),
      seat: c.seat,
      name: str(c.name) || seatName(state, c.seat),
      kind: 'cancel',
      text: '撤销了前往「' + (loc ? loc.name : prop.to) + '」的提议',
      clock: engine.getClock(state)
    });
    return { ok: true, proposal: prop };
  }

  function markDeparted(state, cd, seat, name, at, G) {
    const o = ensureOnline(state);
    const key = String(seat);
    if (o.departed[key]) return { changed: false, committed: null, transition: null };
    o.departed[key] = true;
    const nm = name || seatName(state, seat);
    appendFeed(state, {
      id: 'left:' + key,
      at: Number(at) || Date.now(),
      seat: Number(seat),
      name: nm,
      kind: 'left',
      text: '离开了调查，身份由其余成员接管',
      clock: null
    });
    const resolved = resolveMoves(state, cd, G);
    return {
      changed: true,
      committed: resolved.committed,
      transition: resolved.committed ? { from: resolved.from, to: resolved.to, location: resolved.location } : null
    };
  }

  /* ---------- 报告草稿 ---------- */

  function setReportAnswer(state, qid, value, seat, at) {
    ensureOnline(state);
    if (!isObj(state.reportDraft)) state.reportDraft = {};
    state.reportDraft[qid] = clone(value);
    state.online.reportMeta[qid] = { at: Number(at) || Date.now(), seat: Number(seat) || 0 };
  }

  function valueKey(v) { return JSON.stringify(v); }

  /* ---------- 合并 ---------- */

  function mergeBoolMap(a, b) {
    const out = {};
    Object.keys(cloneMap(a)).forEach(function (k) { if (a[k]) out[k] = true; });
    Object.keys(cloneMap(b)).forEach(function (k) { if (b[k]) out[k] = true; });
    return out;
  }

  function mergeRecord(a, b) {
    const ak = Number(a && a.t) || 0;
    const bk = Number(b && b.t) || 0;
    if (ak !== bk) return ak < bk ? clone(a) : clone(b);
    const as = Number(a && a.seat);
    const bs = Number(b && b.seat);
    const aHas = typeof as === 'number' && isFinite(as);
    const bHas = typeof bs === 'number' && isFinite(bs);
    if (aHas && bHas && as !== bs) return as < bs ? clone(a) : clone(b);
    if (aHas !== bHas) return aHas ? clone(a) : clone(b);
    const sa = valueKey(a || null);
    const sb = valueKey(b || null);
    return sa <= sb ? clone(a) : clone(b);
  }

  function mergeEvidenceMap(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      if (!am[k]) out[k] = clone(bm[k]);
      else if (!bm[k]) out[k] = clone(am[k]);
      else out[k] = mergeRecord(am[k], bm[k]);
    });
    return out;
  }

  function mergeMapMax(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      const av = Number(am[k]) || 0;
      const bv = Number(bm[k]) || 0;
      out[k] = Math.max(av, bv);
    });
    return out;
  }

  function mergeAnyMap(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    Object.keys(am).forEach(function (k) {
      out[k] = bm[k] !== undefined ? mergeRecord(am[k], bm[k]) : clone(am[k]);
    });
    Object.keys(bm).forEach(function (k) {
      if (out[k] === undefined) out[k] = clone(bm[k]);
    });
    return out;
  }

  function mergeTimeOps(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      const av = Number(am[k]);
      const bv = Number(bm[k]);
      const aOk = isFinite(av);
      const bOk = isFinite(bv);
      out[k] = aOk && bOk ? Math.max(av, bv) : (aOk ? av : (bOk ? bv : 0));
    });
    return out;
  }

  function mergeFirstRecord(a, b) {
    if (a == null) return b == null ? null : clone(b);
    if (b == null) return clone(a);
    const at = Number(a && a.t) || 0;
    const bt = Number(b && b.t) || 0;
    if (at !== bt) return at < bt ? clone(a) : clone(b);
    const av = valueKey(a);
    const bv = valueKey(b);
    return av <= bv ? clone(a) : clone(b);
  }

  function mergeFirstRecordMap(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      const x = am[k];
      const y = bm[k];
      if (x == null && y == null) return;
      if (x == null) { if (y) out[k] = clone(y); return; }
      if (y == null) { if (x) out[k] = clone(x); return; }
      if (!x && !y) return;
      const rec = mergeFirstRecord(x, y);
      if (rec) out[k] = rec;
    });
    return out;
  }

  function mergeDoorStates(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      const da = isObj(am[k]) ? am[k] : {};
      const db = isObj(bm[k]) ? bm[k] : {};
      const steps = mergeFirstRecordMap(da.steps, db.steps);
      const failures = Math.max(Number(da.failures) || 0, Number(db.failures) || 0);
      const entry = { steps: steps, failures: failures > 0 ? Math.floor(failures) : 0 };
      const open = mergeFirstRecord(da.open || null, db.open || null);
      if (open) entry.open = open;
      out[k] = entry;
    });
    return out;
  }

  function pruneConsumedInventory(out, cd) {
    if (!out || !isObj(out.inventory) || !cd || !Array.isArray(cd.doors)) return;
    const doors = isObj(out.doors) ? out.doors : {};
    cd.doors.forEach(function (d) {
      if (!d) return;
      const ds = doors[d.id];
      if (!ds || !isObj(ds.steps)) return;
      (d.steps || []).forEach(function (step) {
        if (step && step.type === 'useItem' && step.consume === true && step.item && ds.steps[step.flag]) {
          delete out.inventory[step.item];
        }
      });
    });
  }

  function stableKey(v) {
    if (v === undefined) return 'undefined';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableKey).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ':' + stableKey(v[k]);
    }).join(',') + '}';
  }

  function sharedSig(s, cd, engine) {
    if (!s) return '';
    return stableKey({
      phase: s.phase,
      location: s.location,
      visitedLocations: (Array.isArray(s.visitedLocations) ? s.visitedLocations : []).slice().sort(),
      timeOps: s.timeOps || {},
      clock: engine ? engine.getClock(s) : (Number(s.clock) || 0),
      searched: s.searched || {},
      evidences: s.evidences || {},
      interrogations: s.interrogations || {},
      inferences: s.inferences || {},
      puzzleFailures: s.puzzleFailures || {},
      inventory: s.inventory || {},
      flags: s.flags || {},
      doors: s.doors || {},
      reportDraft: s.reportDraft || {},
      result: s.result || null
    });
  }

  function mergeProposals(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      const x = am[k];
      const y = bm[k];
      if (!x) { out[k] = clone(y); return; }
      if (!y) { out[k] = clone(x); return; }
      const base = valueKey(x) <= valueKey(y) ? x : y;
      const other = base === x ? y : x;
      const confirms = {};
      Object.keys(isObj(x.confirms) ? x.confirms : {}).forEach(function (s) { if (x.confirms[s]) confirms[s] = true; });
      Object.keys(isObj(y.confirms) ? y.confirms : {}).forEach(function (s) { if (y.confirms[s]) confirms[s] = true; });
      out[k] = {
        id: base.id || other.id,
        from: base.from != null ? base.from : other.from,
        to: base.to != null ? base.to : other.to,
        by: base.by != null ? base.by : other.by,
        byName: base.byName != null ? base.byName : other.byName,
        at: Number(base.at) || Number(other.at) || 0,
        confirms: confirms,
        cancelled: x.cancelled || y.cancelled || null,
        done: !!(x.done || y.done)
      };
    });
    return out;
  }

  function mergeFeed(a, b) {
    const map = {};
    const push = function (arr) {
      (Array.isArray(arr) ? arr : []).forEach(function (e) {
        if (!e || !e.id) return;
        if (!map[e.id]) map[e.id] = clone(e);
        else {
          const x = map[e.id];
          if (compareFeed(e, x) < 0) map[e.id] = clone(e);
        }
      });
    };
    push(a);
    push(b);
    const list = Object.keys(map).map(function (k) { return map[k]; }).sort(compareFeed);
    return list.slice(Math.max(0, list.length - FEED_MAX));
  }

  function mergeRoster(a, b) {
    const out = {};
    const am = cloneMap(a);
    const bm = cloneMap(b);
    const keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      if (!am[k]) out[k] = clone(bm[k]);
      else if (!bm[k]) out[k] = clone(am[k]);
      else out[k] = valueKey(am[k]) <= valueKey(bm[k]) ? clone(am[k]) : clone(bm[k]);
    });
    return out;
  }

  function pickClosure(local, remote) {
    const lc = local && local.phase === 'closed';
    const rc = remote && remote.phase === 'closed';
    if (!lc && !rc) return null;
    if (lc && !rc) return local;
    if (!lc && rc) return remote;
    const lm = (local.online && local.online.closedAt) || 0;
    const rm = (remote.online && remote.online.closedAt) || 0;
    if (lm !== rm) return lm < rm ? local : remote;
    const ls = local.online && local.online.closedBy;
    const rs = remote.online && remote.online.closedBy;
    const lv = ls == null ? 99 : Number(ls);
    const rv = rs == null ? 99 : Number(rs);
    if (lv !== rv) return lv < rv ? local : remote;
    return valueKey(local) <= valueKey(remote) ? local : remote;
  }

  function mergeReport(local, remote, out) {
    const lMeta = isObj(local.online && local.online.reportMeta) ? local.online.reportMeta : {};
    const rMeta = isObj(remote.online && remote.online.reportMeta) ? remote.online.reportMeta : {};
    const lDraft = cloneMap(local.reportDraft);
    const rDraft = cloneMap(remote.reportDraft);
    const qids = {};
    Object.keys(lDraft).forEach(function (k) { qids[k] = true; });
    Object.keys(rDraft).forEach(function (k) { qids[k] = true; });
    Object.keys(lMeta).forEach(function (k) { qids[k] = true; });
    Object.keys(rMeta).forEach(function (k) { qids[k] = true; });
    const draft = {};
    const meta = {};
    Object.keys(qids).forEach(function (qid) {
      const lm = lMeta[qid] || null;
      const rm = rMeta[qid] || null;
      let pick = null; // 'l' | 'r'
      if (lm && rm) {
        const la = Number(lm.at) || 0;
        const ra = Number(rm.at) || 0;
        if (la !== ra) pick = la > ra ? 'l' : 'r';
        else if (Number(lm.seat) !== Number(rm.seat)) pick = Number(lm.seat) < Number(rm.seat) ? 'l' : 'r';
        else pick = valueKey(lDraft[qid]) <= valueKey(rDraft[qid]) ? 'l' : 'r';
      } else if (lm) pick = 'l';
      else if (rm) pick = 'r';
      else if (lDraft[qid] !== undefined && rDraft[qid] !== undefined) {
        pick = valueKey(lDraft[qid]) <= valueKey(rDraft[qid]) ? 'l' : 'r';
      } else pick = lDraft[qid] !== undefined ? 'l' : 'r';
      const val = pick === 'l' ? lDraft[qid] : rDraft[qid];
      if (val !== undefined) {
        draft[qid] = clone(val);
        meta[qid] = pick === 'l' ? clone(lm || { at: 0, seat: -1 }) : clone(rm || { at: 0, seat: -1 });
      }
    });
    out.reportDraft = draft;
    out.online.reportMeta = meta;
  }

  function mergeState(local, remote, ctx, cd, G) {
    const engine = resolveG(G);
    if (!local) return remote ? clone(remote) : remote;
    if (!remote) return clone(local);

    ensureOnline(local);
    ensureOnline(remote);
    const lo = local.online;
    const ro = remote.online;

    const out = {
      version: local.version || remote.version,
      caseId: local.caseId || remote.caseId,
      phase: 'investigate',
      location: local.location,
      visitedLocations: [],
      timeOps: mergeTimeOps(local.timeOps, remote.timeOps),
      clock: 0,
      searched: mergeBoolMap(local.searched, remote.searched),
      evidences: mergeEvidenceMap(local.evidences, remote.evidences),
      interrogations: mergeBoolMap(local.interrogations, remote.interrogations),
      inferences: mergeAnyMap(local.inferences, remote.inferences),
      puzzleFailures: mergeMapMax(local.puzzleFailures, remote.puzzleFailures),
      inventory: mergeFirstRecordMap(local.inventory, remote.inventory),
      flags: mergeFirstRecordMap(local.flags, remote.flags),
      doors: mergeDoorStates(local.doors, remote.doors),
      reportDraft: {},
      result: null,
      online: {}
    };
    pruneConsumedInventory(out, cd);

    // 换场：已提交的 moveSeq 更高的一方决定地点
    const rows = [{ s: local, o: lo, seq: Number(lo.moveSeq) || 0 }, { s: remote, o: ro, seq: Number(ro.moveSeq) || 0 }];
    rows.sort(function (a, b) {
      if (b.seq !== a.seq) return b.seq - a.seq;
      return str(a.s.location).localeCompare(str(b.s.location));
    });
    const locSrc = rows[0];
    const seq = Math.max(Number(lo.moveSeq) || 0, Number(ro.moveSeq) || 0);
    out.location = engine && engine.getLocation(cd, locSrc.s.location) ? locSrc.s.location : local.location;
    const visited = {};
    (Array.isArray(local.visitedLocations) ? local.visitedLocations : []).forEach(function (id) {
      if (!engine || engine.getLocation(cd, id)) visited[id] = true;
    });
    (Array.isArray(remote.visitedLocations) ? remote.visitedLocations : []).forEach(function (id) {
      if (!engine || engine.getLocation(cd, id)) visited[id] = true;
    });
    visited[out.location] = true;
    out.visitedLocations = Object.keys(visited);

    const closure = pickClosure(local, remote);
    const startA = Number(lo.startedAt) || 0;
    const startB = Number(ro.startedAt) || 0;
    const started = startA && startB ? Math.min(startA, startB) : (startA || startB);
    out.online = {
      schema: SCHEMA,
      startedAt: started,
      roster: mergeRoster(lo.roster, ro.roster),
      departed: mergeBoolMap(lo.departed, ro.departed),
      moveSeq: seq,
      proposals: mergeProposals(lo.proposals, ro.proposals),
      feed: mergeFeed(lo.feed, ro.feed),
      reportMeta: {},
      closedAt: 0,
      closedBy: null
    };

    if (closure) {
      out.phase = 'closed';
      out.result = clone(closure.result);
      out.reportDraft = cloneMap(closure.reportDraft);
      out.online.reportMeta = cloneMap(closure.online.reportMeta);
      out.online.closedAt = Number(closure.online.closedAt) || 0;
      out.online.closedBy = closure.online.closedBy == null ? null : closure.online.closedBy;
    } else {
      mergeReport(local, remote, out);
    }

    if (!closure) resolveMoves(out, cd, engine);
    out.clock = engine ? engine.getClock(out) : 0;
    if (!out.visitedLocations || out.visitedLocations.indexOf(out.location) < 0) {
      out.visitedLocations = (out.visitedLocations || []).concat([out.location]);
    }

    // 保留同步层的新鲜度元数据
    const lrev = Number(local.rev) || 0;
    const rrev = Number(remote.rev) || 0;
    const metaSrc = rrev >= lrev ? remote : local;
    if (typeof metaSrc.rev === 'number') out.rev = metaSrc.rev;
    if (typeof metaSrc._ts === 'number') out._ts = metaSrc._ts;
    if (metaSrc._pushId) out._pushId = metaSrc._pushId;
    return out;
  }

  function checkHostDrift(local, remote, cd, G) {
    if (!local || !remote || !local.phase) return false;
    const engine = resolveG(G);
    if (!engine || !cd) return false;
    let merged = null;
    try { merged = mergeState(local, remote, {}, cd, engine); }
    catch (e) { return false; }
    if (!merged) return false;
    return sharedSig(merged, cd, engine) !== sharedSig(remote, cd, engine);
  }

  function checkOwnMismatch(merged, remote, seat, cd, G) {
    if (!merged || !remote || !merged.phase) return false;
    if (seat === null || seat === undefined || !isFinite(Number(seat))) return false;
    const engine = resolveG(G);
    return sharedSig(merged, cd, engine || null) !== sharedSig(remote, cd, engine || null);
  }

  const api = {
    SCHEMA: SCHEMA,
    ROLE_SETS: ROLE_SETS,
    rolesForCount: rolesForCount,
    rosterFromSeats: rosterFromSeats,
    createOnlineState: createOnlineState,
    ensureOnline: ensureOnline,
    activeSeatIndexes: activeSeatIndexes,
    rolesForSeat: rolesForSeat,
    seatName: seatName,
    activeProposal: activeProposal,
    proposalConfirmCount: proposalConfirmCount,
    allConfirmed: allConfirmed,
    proposeMove: proposeMove,
    confirmMove: confirmMove,
    cancelMove: cancelMove,
    resolveMoves: resolveMoves,
    markDeparted: markDeparted,
    appendFeed: appendFeed,
    setReportAnswer: setReportAnswer,
    mergeState: mergeState,
    checkHostDrift: checkHostDrift,
    checkOwnMismatch: checkOwnMismatch
  };

  if (root) root.CDOnline = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
