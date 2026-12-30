/* 合议侦探 · 核心规则引擎
 * 纯逻辑、无 DOM 依赖；浏览器挂到 window.CDG，Node 可直接 require。
 * 所有计时都按 opId 去重累加（timeOps），为后续联机合并/重试预留幂等性。
 */
(function (root) {
  'use strict';

  const STATE_VERSION = 1;
  const TIME_GRADE_RATIO = { S: 1, A: 0.8, B: 0.6, C: 0.2 };

  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function allRoleIds(cd) {
    return (cd.roles || []).map(function (r) { return r.id; });
  }

  function resolveRoles(cd, opts) {
    if (opts && Array.isArray(opts.roles) && opts.roles.length) return opts.roles;
    return allRoleIds(cd);
  }

  /* ---------- 查询辅助 ---------- */

  function getLocation(cd, id) {
    return (cd.locations || []).find(function (l) { return l.id === id; }) || null;
  }

  function getHotspot(cd, locationId, hotspotId) {
    const loc = getLocation(cd, locationId);
    if (!loc) return null;
    const h = (loc.hotspots || []).find(function (x) { return x.id === hotspotId; });
    return h ? { location: loc, hotspot: h } : null;
  }

  function findHotspot(cd, hotspotId) {
    const locs = cd.locations || [];
    for (let i = 0; i < locs.length; i++) {
      const h = (locs[i].hotspots || []).find(function (x) { return x.id === hotspotId; });
      if (h) return { location: locs[i], hotspot: h };
    }
    return null;
  }

  function getEvidence(cd, id) {
    return (cd.evidences || []).find(function (e) { return e.id === id; }) || null;
  }

  function getSuspect(cd, id) {
    return (cd.suspects || []).find(function (s) { return s.id === id; }) || null;
  }

  function getRole(cd, id) {
    return (cd.roles || []).find(function (r) { return r.id === id; }) || null;
  }

  function roleName(cd, id) {
    const r = getRole(cd, id);
    return r ? r.name : id;
  }

  function getInterrogation(cd, id) {
    return (cd.interrogations || []).find(function (it) { return it.id === id; }) || null;
  }

  function getInference(cd, id) {
    return (cd.inferences || []).find(function (x) { return x.id === id; }) || null;
  }

  /* ---------- 状态与计时 ---------- */

  function createState(cd, opts) {
    const startLoc = (opts && opts.startLocation) || cd.startLocation
      || (cd.locations && cd.locations[0] && cd.locations[0].id) || 'study';
    return {
      version: STATE_VERSION,
      caseId: cd.id,
      phase: 'investigate',
      location: startLoc,
      visitedLocations: [startLoc],
      timeOps: {},
      clock: 0,
      searched: {},
      evidences: {},
      interrogations: {},
      inferences: {},
      puzzleFailures: {},
      inventory: {},
      flags: {},
      doors: {},
      reportDraft: {},
      result: null
    };
  }

  function sumTimeOps(state) {
    const ops = state && state.timeOps;
    let total = 0;
    if (!isObj(ops)) return 0;
    Object.keys(ops).forEach(function (k) {
      const n = Number(ops[k]);
      if (isFinite(n)) total += n;
    });
    return total;
  }

  function getClock(state) {
    return sumTimeOps(state);
  }

  function addTimeOp(state, opId, cost) {
    if (!isObj(state.timeOps)) state.timeOps = {};
    if (Object.prototype.hasOwnProperty.call(state.timeOps, opId)) {
      state.clock = sumTimeOps(state);
      return 0;
    }
    state.timeOps[opId] = cost;
    state.clock = sumTimeOps(state);
    return cost;
  }

  function normalizeInventory(raw, cd) {
    const out = {};
    if (!isObj(raw)) return out;
    const known = cd && Array.isArray(cd.items) ? cd.items : null;
    Object.keys(raw).forEach(function (id) {
      if (!isObj(raw[id])) return;
      if (known && !known.some(function (it) { return it.id === id; })) return;
      out[id] = raw[id];
    });
    return out;
  }

  function normalizeFlags(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).forEach(function (id) {
      if (raw[id]) out[id] = isObj(raw[id]) ? raw[id] : { by: 'any', t: 0 };
    });
    return out;
  }

  function normalizeDoorStates(raw, cd) {
    const out = {};
    if (!isObj(raw)) return out;
    (cd.doors || []).forEach(function (d) {
      const src = raw[d.id];
      if (!isObj(src)) return;
      const steps = {};
      if (isObj(src.steps)) {
        (d.steps || []).forEach(function (s) {
          if (s && s.type === 'useItem' && isObj(src.steps[s.flag])) steps[s.flag] = src.steps[s.flag];
        });
      }
      const failures = Number(src.failures);
      const entry = { steps: steps, failures: failures > 0 ? Math.floor(failures) : 0 };
      if (isObj(src.open)) entry.open = src.open;
      out[d.id] = entry;
    });
    return out;
  }

  function normalizeState(raw, cd) {
    if (!isObj(raw) || raw.version !== STATE_VERSION || raw.caseId !== cd.id) return null;
    if (raw.phase !== 'investigate' && raw.phase !== 'closed') return null;
    const base = createState(cd);
    const state = Object.assign({}, base, raw, {
      visitedLocations: Array.isArray(raw.visitedLocations) && raw.visitedLocations.length
        ? raw.visitedLocations.filter(function (id) { return !!getLocation(cd, id); })
        : base.visitedLocations.slice(),
      timeOps: isObj(raw.timeOps) ? raw.timeOps : {},
      searched: isObj(raw.searched) ? raw.searched : {},
      evidences: isObj(raw.evidences) ? raw.evidences : {},
      interrogations: isObj(raw.interrogations) ? raw.interrogations : {},
      inferences: isObj(raw.inferences) ? raw.inferences : {},
      puzzleFailures: isObj(raw.puzzleFailures) ? raw.puzzleFailures : {},
      inventory: normalizeInventory(raw.inventory, cd),
      flags: normalizeFlags(raw.flags),
      doors: normalizeDoorStates(raw.doors, cd),
      reportDraft: isObj(raw.reportDraft) ? raw.reportDraft : {}
    });
    if (!getLocation(cd, state.location)) state.location = base.location;
    if (state.visitedLocations.indexOf(state.location) < 0) state.visitedLocations.push(state.location);
    state.clock = sumTimeOps(state);
    if (state.phase === 'closed') {
      if (!isObj(state.result) || typeof state.result.total !== 'number') return null;
    } else {
      state.result = null;
    }
    return state;
  }

  /* ---------- 证据记录 ---------- */

  function hasEvidence(state, evidenceId) {
    return !!(state && state.evidences && state.evidences[evidenceId]);
  }

  function addEvidence(state, cd, evidenceId, by) {
    if (!isObj(state.evidences)) state.evidences = {};
    const evidence = getEvidence(cd, evidenceId);
    if (!evidence) return { evidence: null, added: false };
    if (state.evidences[evidenceId]) return { evidence: evidence, added: false };
    state.evidences[evidenceId] = { by: by || 'any', t: getClock(state) };
    return { evidence: evidence, added: true };
  }

  /* ---------- 道具 / 标记 ---------- */

  function getItem(cd, itemId) {
    return (cd.items || []).find(function (it) { return it.id === itemId; }) || null;
  }

  function hasItem(state, itemId) {
    return !!(state && isObj(state.inventory) && state.inventory[itemId]);
  }

  function actorBy(by) {
    return by === undefined || by === null || by === '' ? 'any' : String(by);
  }

  function addItem(state, cd, itemId, by) {
    const item = getItem(cd, itemId);
    if (!state || !item) return { item: null, added: false };
    if (!isObj(state.inventory)) state.inventory = {};
    if (state.inventory[itemId]) return { item: item, added: false };
    state.inventory[itemId] = { by: actorBy(by), t: getClock(state) };
    return { item: item, added: true };
  }

  function hasFlag(state, flagId) {
    return !!(state && isObj(state.flags) && state.flags[flagId]);
  }

  function addFlag(state, flagId, by) {
    if (!state || !flagId) return false;
    if (!isObj(state.flags)) state.flags = {};
    if (state.flags[flagId]) return false;
    state.flags[flagId] = { by: actorBy(by), t: getClock(state) };
    return true;
  }

  /* ---------- 门禁 / 超时 ---------- */

  function getDoor(cd, doorId) {
    return (cd.doors || []).find(function (d) { return d.id === doorId; }) || null;
  }

  function isDoorOpen(state, doorId) {
    return !!(state && isObj(state.doors) && isObj(state.doors[doorId]) && state.doors[doorId].open);
  }

  function getDoorState(state, doorId) {
    if (!isObj(state.doors)) state.doors = {};
    if (!isObj(state.doors[doorId])) state.doors[doorId] = { steps: {}, failures: 0 };
    const ds = state.doors[doorId];
    if (!isObj(ds.steps)) ds.steps = {};
    if (typeof ds.failures !== 'number' || !isFinite(ds.failures)) ds.failures = 0;
    return ds;
  }

  function nextDoorStep(state, door) {
    const ds = (state && isObj(state.doors) && isObj(state.doors[door.id])) ? state.doors[door.id] : null;
    if (ds && ds.open) return null;
    const steps = Array.isArray(door.steps) ? door.steps : [];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (!s) continue;
      if (s.type === 'useItem') {
        if (ds && isObj(ds.steps) && ds.steps[s.flag]) continue;
        return s;
      }
      if (s.type === 'code') return s;
    }
    return null;
  }

  function doorStatus(state, cd, doorId) {
    const door = getDoor(cd, doorId);
    if (!door) return { locked: false, missingItems: [], nextStep: null, open: false };
    const ds = (state && isObj(state.doors) && isObj(state.doors[doorId]))
      ? state.doors[doorId] : { steps: {}, failures: 0 };
    const open = !!ds.open;
    if (open) {
      return { locked: false, missingItems: [], nextStep: null, open: true, failures: ds.failures || 0 };
    }
    const nextStep = nextDoorStep(state, door);
    const missingItems = [];
    if (nextStep && nextStep.type === 'useItem' && nextStep.item && !hasItem(state, nextStep.item)) {
      missingItems.push(nextStep.item);
    }
    return {
      locked: true,
      missingItems: missingItems,
      nextStep: nextStep,
      open: false,
      failures: ds.failures || 0
    };
  }

  function isTimedOut(state, cd) {
    const clock = cd && cd.clock;
    if (!clock || typeof clock.deadline !== 'number' || !isFinite(clock.deadline)) return false;
    if (getClock(state) < clock.deadline) return false;
    const flag = clock.deadlineFlag || 'oxygen-restored';
    return !hasFlag(state, flag);
  }

  function timeoutResult() {
    return { ok: false, error: '供氧耗尽', timeout: true };
  }

  /* ---------- 地点顺序解锁 ---------- */

  function hasRoomFlow(cd) {
    return !!(cd && cd.roomFlow && cd.roomFlow.mode === 'sequence'
      && Array.isArray(cd.roomFlow.order) && cd.roomFlow.order.length > 0);
  }

  function conditionMet(state, key) {
    if (!state || typeof key !== 'string' || !key) return false;
    if (key.indexOf('item:') === 0) return hasItem(state, key.slice(5));
    if (key.indexOf('spot:') === 0) return !!(state.searched && state.searched[key.slice(5)]);
    if (key.indexOf('ask:') === 0) return !!(state.interrogations && state.interrogations[key.slice(4)]);
    if (key.indexOf('visited:') === 0) return isLocationVisited(state, key.slice(8));
    if (key.indexOf('flag:') === 0) return hasFlag(state, key.slice(5));
    if (key.indexOf('door:') === 0) return isDoorOpen(state, key.slice(5));
    return hasEvidence(state, key);
  }

  function conditionsMet(state, keys) {
    const list = Array.isArray(keys) ? keys : (keys === undefined || keys === null ? [] : [keys]);
    return list.every(function (key) { return conditionMet(state, key); });
  }

  function hotspotVisible(state, cd, h) {
    if (!h) return false;
    if (h.requires === undefined || h.requires === null) return true;
    return conditionsMet(state, h.requires);
  }

  function visibleHotspots(state, cd, loc) {
    if (!loc || !Array.isArray(loc.hotspots)) return [];
    return loc.hotspots.filter(function (h) { return hotspotVisible(state, cd, h); });
  }

  function letterVisible(state, cd, letter) {
    if (!letter) return false;
    return conditionsMet(state, letter.when);
  }

  function visibleLetters(state, cd) {
    return (cd && Array.isArray(cd.letters) ? cd.letters : []).filter(function (letter) {
      return letterVisible(state, cd, letter);
    });
  }

  function conditionLabel(cd, key) {
    if (typeof key !== 'string' || !key) return '';
    if (key.indexOf('visited:') === 0) {
      const loc = getLocation(cd, key.slice(8));
      return '前往「' + (loc ? loc.name : key.slice(8)) + '」调查';
    }
    if (key.indexOf('spot:') === 0) {
      const spotId = key.slice(5);
      const hit = findHotspot(cd, spotId);
      return '调查「' + (hit && hit.hotspot ? hit.hotspot.name : spotId) + '」';
    }
    if (key.indexOf('ask:') === 0) {
      const it = getInterrogation(cd, key.slice(4));
      return '询问「' + (it ? it.prompt : key.slice(4)) + '」';
    }
    if (key.indexOf('item:') === 0) {
      const itemId = key.slice(5);
      const item = (cd && cd.items || []).find(function (x) { return x.id === itemId; });
      return '获得道具「' + (item ? item.name : itemId) + '」';
    }
    if (key.indexOf('flag:') === 0) {
      const flagId = key.slice(5);
      let hs = null;
      (cd && cd.locations || []).forEach(function (loc) {
        (loc.hotspots || []).forEach(function (h) { if (!hs && h.flag === flagId) hs = h; });
      });
      return '完成「' + (hs ? hs.name : flagId) + '」';
    }
    if (key.indexOf('door:') === 0) {
      const door = getDoor(cd, key.slice(5));
      return '开启「' + (door ? door.name : key.slice(5)) + '」';
    }
    const ev = getEvidence(cd, key);
    return '获得证物「' + (ev ? ev.name : key) + '」';
  }

  function roomConditions(cd, locationId) {
    if (!hasRoomFlow(cd)) return [];
    const raw = cd.roomFlow.unlock ? cd.roomFlow.unlock[locationId] : null;
    if (raw === undefined || raw === null) return [];
    return (Array.isArray(raw) ? raw : [raw]).slice();
  }

  function isLocationVisited(state, locationId) {
    return !!(state && Array.isArray(state.visitedLocations)
      && state.visitedLocations.indexOf(locationId) >= 0);
  }

  function roomLockInfo(state, cd, locationId) {
    if (!state || !hasRoomFlow(cd) || !locationId) return null;
    const order = cd.roomFlow.order;
    const idx = order.indexOf(locationId);
    if (idx <= 0) return null;
    // 已访问地点始终可回访，旧存档不追溯锁死
    if (isLocationVisited(state, locationId)) return null;
    const loc = getLocation(cd, locationId);
    const prevId = order[idx - 1];
    const prevLoc = getLocation(cd, prevId);
    const prevVisited = isLocationVisited(state, prevId);
    const keys = roomConditions(cd, locationId);
    const met = keys.filter(function (key) { return conditionMet(state, key); }).length;
    const conditionsMet = met === keys.length;
    if (prevVisited && conditionsMet) return null;
    const locName = loc ? loc.name : locationId;
    const prevName = prevLoc ? prevLoc.name : prevId;
    let message;
    if (!prevVisited) {
      message = '需先前往「' + prevName + '」调查，才能解锁「' + locName + '」。';
    } else {
      message = '「' + locName + '」尚未解锁：请完成前置调查（' + met + '/' + keys.length + '）。';
    }
    return {
      locationId: locationId,
      location: loc,
      previousId: prevId,
      previousName: prevName,
      previousVisited: prevVisited,
      conditions: keys,
      met: met,
      total: keys.length,
      conditionsMet: conditionsMet,
      message: message
    };
  }

  function locationUnlocked(state, cd, locationId) {
    return !roomLockInfo(state, cd, locationId);
  }

  function doorBlocksMove(state, door, fromId, toId) {
    if (!door || !door.connects || isDoorOpen(state, door.id)) return false;
    const from = door.connects.from;
    const to = door.connects.to;
    if (!from || !to) return false;
    if ((fromId === from && toId === to) || (fromId === to && toId === from)) return true;
    // 受门禁保护的一侧只能先开门进入，避免从其他地点绕过门禁
    return toId === to && fromId !== to;
  }

  /* ---------- 移动 / 搜查 / 机关 ---------- */

  function moveTo(state, cd, locationId) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const loc = getLocation(cd, locationId);
    if (!loc) return { ok: false, error: '地点不存在' };
    if (state.location === locationId) {
      return { ok: true, moved: false, firstVisit: false, cost: 0, location: loc };
    }
    const blockingDoor = (cd.doors || []).find(function (d) {
      return doorBlocksMove(state, d, state.location, locationId);
    }) || null;
    if (blockingDoor) {
      return {
        ok: false, locked: true, door: blockingDoor, doorId: blockingDoor.id,
        message: blockingDoor.lockedText || (blockingDoor.name + '被锁住了。')
      };
    }
    const roomLock = roomLockInfo(state, cd, locationId);
    if (roomLock) {
      return {
        ok: false, locked: true, roomLock: roomLock, location: loc,
        message: roomLock.message
      };
    }
    state.location = locationId;
    if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
    let firstVisit = false;
    let cost = 0;
    if (state.visitedLocations.indexOf(locationId) < 0) {
      state.visitedLocations.push(locationId);
      firstVisit = true;
      cost = addTimeOp(state, 'move:' + locationId, cd.clock.costs.move);
    }
    return { ok: true, moved: true, firstVisit: firstVisit, cost: cost, location: loc };
  }

  function searchHotspot(state, cd, locationId, hotspotId, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const entry = getHotspot(cd, locationId, hotspotId);
    if (!entry) return { ok: false, error: '检查点不存在' };
    const loc = entry.location;
    const h = entry.hotspot;
    if (state.location !== locationId) return { ok: false, error: '当前不在此地点' };
    if (!hotspotVisible(state, cd, h)) return { ok: false, hidden: true, error: '此处暂时没有可调查的内容' };
    if (h.puzzle) return { ok: false, needPuzzle: true, hotspot: h, location: loc };
    if (h.requiresItem && !hasItem(state, h.requiresItem)) {
      return {
        ok: false, needItem: h.requiresItem,
        message: h.lockedText || '缺少所需道具。',
        hotspot: h, location: loc
      };
    }
    const roles = resolveRoles(cd, opts);
    if (h.role && roles.indexOf(h.role) < 0) {
      return { ok: false, error: '需要【' + roleName(cd, h.role) + '】身份才能搜查此处' };
    }
    const itemDef = h.item ? getItem(cd, h.item) : null;
    if (state.searched[h.id]) {
      return {
        ok: true, already: true, cost: 0, hotspot: h, location: loc,
        evidence: h.evidence ? getEvidence(cd, h.evidence) : null,
        added: false,
        item: itemDef, itemAdded: false,
        flag: h.flag || null, flagAdded: false
      };
    }
    if (!isObj(state.searched)) state.searched = {};
    state.searched[h.id] = true;
    const cost = addTimeOp(state, 'search:' + h.id, cd.clock.costs.search);
    let evidence = null;
    let added = false;
    if (h.evidence) {
      const r = addEvidence(state, cd, h.evidence, h.role || 'any');
      evidence = r.evidence;
      added = r.added;
    }
    let item = itemDef;
    let itemAdded = false;
    if (h.item) {
      const ir = addItem(state, cd, h.item, h.role || 'any');
      item = ir.item;
      itemAdded = ir.added;
    }
    let flag = null;
    let flagAdded = false;
    if (h.flag) {
      flag = h.flag;
      flagAdded = addFlag(state, h.flag, h.role || 'any');
    }
    return {
      ok: true, already: false, cost: cost, hotspot: h, location: loc,
      evidence: evidence, added: added,
      item: item, itemAdded: itemAdded,
      flag: flag, flagAdded: flagAdded
    };
  }

  function applyDoorItem(state, cd, doorId, itemId, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const door = getDoor(cd, doorId);
    if (!door) return { ok: false, error: '门禁不存在' };
    if (!getItem(cd, itemId)) return { ok: false, error: '道具不存在' };
    const ds = getDoorState(state, doorId);
    if (ds.open) {
      return { ok: true, already: true, open: true, nextStep: null, message: door.name + '已经打开了。' };
    }
    const status = doorStatus(state, cd, doorId);
    const step = status.nextStep;
    const done = (door.steps || []).find(function (s) {
      return s && s.type === 'useItem' && s.item === itemId && ds.steps[s.flag];
    }) || null;
    if (!step || step.type !== 'useItem' || step.item !== itemId) {
      if (done) {
        return {
          ok: true, already: true, step: done, nextStep: step,
          message: step ? (step.text || step.hint || door.lockedText || '') : (door.name + '已经打开了。')
        };
      }
      if (step && step.type === 'code') {
        return { ok: false, needCode: true, nextStep: step, message: step.hint || door.lockedText || '请输入权限码。' };
      }
      if (step && step.type === 'useItem') {
        return {
          ok: false, wrongItem: true, needItem: step.item, nextStep: step,
          message: step.text || door.lockedText || '当前步骤无法使用这个道具。'
        };
      }
      return { ok: false, error: '门禁无法用道具打开', nextStep: null, message: door.lockedText || '' };
    }
    if (!hasItem(state, itemId)) {
      return { ok: false, needItem: itemId, nextStep: step, message: step.text || '尚未持有该道具。' };
    }
    const actor = opts && opts.actor != null ? String(opts.actor) : 'any';
    ds.steps[step.flag] = { by: actor, t: getClock(state) };
    if (step.consume === true) delete state.inventory[itemId];
    const next = doorStatus(state, cd, doorId).nextStep;
    const msg = next
      ? (next.text || next.hint || door.lockedText || '')
      : (door.name + '已经打开了。');
    return { ok: true, already: false, step: step, nextStep: next, message: msg };
  }

  function solveDoorCode(state, cd, doorId, input, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const door = getDoor(cd, doorId);
    if (!door) return { ok: false, error: '门禁不存在' };
    const ds = getDoorState(state, doorId);
    if (ds.open) {
      return { ok: true, already: true, open: true, nextStep: null, message: door.name + '已经打开了。' };
    }
    const status = doorStatus(state, cd, doorId);
    const step = status.nextStep;
    if (!step || step.type !== 'code') {
      return {
        ok: false, error: '门禁尚未就绪，请先完成前序步骤', nextStep: step || null,
        message: step ? (step.text || step.hint || door.lockedText || '') : (door.lockedText || '')
      };
    }
    const value = String(input == null ? '' : input).trim();
    if (!/^\d+$/.test(value)) {
      return { ok: false, invalid: true, nextStep: step, error: '请输入数字权限码', message: '请输入数字权限码。' };
    }
    if (value.length !== step.length) {
      return {
        ok: false, invalid: true, nextStep: step,
        error: '权限码应为 ' + step.length + ' 位数字',
        message: '权限码应为 ' + step.length + ' 位数字。'
      };
    }
    if (value === step.code) {
      const actor = opts && opts.actor != null ? String(opts.actor) : 'any';
      ds.open = { by: actor, t: getClock(state) };
      return { ok: true, already: false, open: true, step: step, nextStep: null, message: door.name + '已解锁。' };
    }
    ds.failures = (Number(ds.failures) || 0) + 1;
    const actor = opts && opts.actor != null ? String(opts.actor) : '';
    const opId = actor === ''
      ? ('wrong:door:' + doorId + ':' + ds.failures)
      : ('wrong:door:' + doorId + ':s' + actor + ':' + ds.failures);
    const cost = addTimeOp(state, opId, cd.clock.costs.wrongCode);
    return {
      ok: false, wrong: true, cost: cost, failures: ds.failures,
      nextStep: step, message: step.failText || '权限码错误。'
    };
  }

  function solvePuzzle(state, cd, locationId, hotspotId, input, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const entry = getHotspot(cd, locationId, hotspotId);
    if (!entry || !entry.hotspot.puzzle) return { ok: false, error: '这里没有需要解开的机关' };
    const loc = entry.location;
    const h = entry.hotspot;
    const pz = h.puzzle;
    if (state.location !== locationId) return { ok: false, error: '当前不在此地点' };
    if (!hotspotVisible(state, cd, h)) return { ok: false, hidden: true, error: '此处暂时没有可调查的内容' };
    if (state.searched[h.id]) {
      return {
        ok: true, already: true, cost: 0, hotspot: h, location: loc,
        evidence: pz.reward ? getEvidence(cd, pz.reward) : null,
        added: false
      };
    }
    const value = String(input == null ? '' : input).replace(/\D/g, '');
    if (value === pz.code) {
      if (!isObj(state.searched)) state.searched = {};
      state.searched[h.id] = true;
      const cost = addTimeOp(state, 'search:' + h.id, cd.clock.costs.search);
      let evidence = null;
      let added = false;
      if (pz.reward) {
        const r = addEvidence(state, cd, pz.reward, h.role || 'any');
        evidence = r.evidence;
        added = r.added;
      }
      return { ok: true, already: false, cost: cost, hotspot: h, location: loc, evidence: evidence, added: added };
    }
    if (!isObj(state.puzzleFailures)) state.puzzleFailures = {};
    const next = (Number(state.puzzleFailures[h.id]) || 0) + 1;
    state.puzzleFailures[h.id] = next;
    const actor = opts && opts.actor != null ? String(opts.actor) : '';
    const opId = actor === '' ? ('wrong:' + h.id + ':' + next) : ('wrong:' + h.id + ':s' + actor + ':' + next);
    const cost = addTimeOp(state, opId, cd.clock.costs.wrongCode);
    return {
      ok: false, wrong: true, cost: cost, hotspot: h, location: loc,
      message: pz.failText || '密码不对，锁没有打开。'
    };
  }

  /* ---------- 问话 ---------- */

  function suspectLockInfo(state, cd, suspectId) {
    if (!state || !cd || !suspectId) return null;
    const suspect = getSuspect(cd, suspectId);
    if (!suspect) return null;
    const raw = suspect.unlock;
    const keys = raw === undefined || raw === null ? [] : (Array.isArray(raw) ? raw : [raw]);
    if (!keys.length) return null;
    const missing = keys.filter(function (key) { return !conditionMet(state, key); });
    if (!missing.length) return null;
    return {
      suspectId: suspectId,
      suspect: suspect,
      conditions: keys.slice(),
      missing: missing,
      met: keys.length - missing.length,
      total: keys.length,
      message: '「' + suspect.name + '」暂未开放问话：需先' + missing.map(function (key) {
        return conditionLabel(cd, key);
      }).join('、') + '。'
    };
  }

  function suspectUnlocked(state, cd, suspectId) {
    return !suspectLockInfo(state, cd, suspectId);
  }

  function questionRequiresMissing(state, it) {
    const reqs = Array.isArray(it.requires) ? it.requires : [];
    return reqs.filter(function (id) { return !hasEvidence(state, id); });
  }

  function getInterrogationStatus(state, cd, it) {
    if (state && state.interrogations && state.interrogations[it.id]) {
      return { status: 'asked', missing: [] };
    }
    const missing = questionRequiresMissing(state, it);
    if (missing.length) return { status: 'locked', missing: missing };
    return { status: 'available', missing: [] };
  }

  function askQuestion(state, cd, interrogationId, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const it = getInterrogation(cd, interrogationId);
    if (!it) return { ok: false, error: '话题不存在' };
    if (state.interrogations && state.interrogations[it.id]) {
      return {
        ok: true, already: true, cost: 0, interrogation: it,
        evidence: it.reveals ? getEvidence(cd, it.reveals) : null,
        added: false
      };
    }
    const suspectLock = suspectLockInfo(state, cd, it.suspect);
    if (suspectLock) {
      return { ok: false, error: suspectLock.message, suspectLock: suspectLock };
    }
    const missing = questionRequiresMissing(state, it);
    if (missing.length) {
      return {
        ok: false, error: '需要先获得相关证物：' + missing.map(function (id) {
          const e = getEvidence(cd, id);
          return e ? e.name : id;
        }).join('、'),
        missing: missing
      };
    }
    const roles = resolveRoles(cd, opts);
    if (it.role && roles.indexOf(it.role) < 0) {
      return { ok: false, error: '需要【' + roleName(cd, it.role) + '】身份才能问出这个话题' };
    }
    if (!isObj(state.interrogations)) state.interrogations = {};
    state.interrogations[it.id] = true;
    const cost = addTimeOp(state, 'question:' + it.id, cd.clock.costs.question);
    let evidence = null;
    let added = false;
    if (it.reveals) {
      const r = addEvidence(state, cd, it.reveals, 'interview');
      evidence = r.evidence;
      added = r.added;
    }
    return { ok: true, already: false, cost: cost, interrogation: it, evidence: evidence, added: added };
  }

  /* ---------- 证据推理配对 ---------- */

  function makeInference(state, cd, idA, idB) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (isTimedOut(state, cd)) return timeoutResult();
    if (!idA || !idB || idA === idB) return { ok: false, error: '请选择两条不同的证物' };
    if (!hasEvidence(state, idA) || !hasEvidence(state, idB)) {
      return { ok: false, error: '只能使用已经获得的证物进行推理' };
    }
    const key = [idA, idB].slice().sort().join('|');
    const inf = (cd.inferences || []).find(function (x) {
      return [x.pair[0], x.pair[1]].slice().sort().join('|') === key;
    }) || null;
    if (!inf) {
      return { ok: false, noMatch: true, message: '这两条证据暂时无法推出有效结论。' };
    }
    if (!isObj(state.inferences)) state.inferences = {};
    const already = !!state.inferences[inf.id];
    if (!already) state.inferences[inf.id] = { pair: [idA, idB], t: getClock(state) };
    return { ok: true, already: already, inference: inf };
  }

  /* ---------- 结案与复盘 ---------- */

  function answerFraction(q, chosen) {
    if (q.type === 'multi') {
      const ans = Array.isArray(q.answer) ? q.answer : [];
      if (!Array.isArray(chosen)) return 0;
      const ansSet = new Set(ans);
      const chosenSet = new Set(chosen);
      let hits = 0;
      let fp = 0;
      chosenSet.forEach(function (k) {
        if (ansSet.has(k)) hits++;
        else fp++;
      });
      return Math.max(0, (hits - fp) / (ans.length || 1));
    }
    return chosen === q.answer ? 1 : 0;
  }

  function validateReportAnswers(cd, answers) {
    const missing = [];
    (cd.solution.questions || []).forEach(function (q) {
      const v = answers ? answers[q.id] : undefined;
      if (q.type === 'multi') {
        if (!Array.isArray(v) || v.length === 0) missing.push(q.id);
      } else if (typeof v !== 'string' || !v) {
        missing.push(q.id);
      }
    });
    return missing;
  }

  function timeGradeOf(state, cd) {
    const t = getClock(state);
    const bands = (cd.clock && cd.clock.bands) || [];
    for (let i = 0; i < bands.length; i++) {
      if (t <= bands[i].max) return bands[i].grade;
    }
    return bands.length ? bands[bands.length - 1].grade : 'C';
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function submitReport(state, cd, answers) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '已经提交过结案' };
    if (isTimedOut(state, cd)) return timeoutResult();
    const requireFlags = cd.solution && Array.isArray(cd.solution.requireFlags)
      ? cd.solution.requireFlags : [];
    const missingFlags = requireFlags.filter(function (f) { return !hasFlag(state, f); });
    if (missingFlags.length) {
      return {
        ok: false,
        error: (cd.solution && cd.solution.requireFlagsText) || '请先关闭 B2 通风旁路，恢复供氧',
        missingFlags: missingFlags
      };
    }
    const missing = validateReportAnswers(cd, answers);
    if (missing.length) return { ok: false, error: '尚有结案题未作答', missing: missing };

    const qs = cd.solution.questions;
    const perQ = qs.map(function (q) {
      const chosen = answers[q.id];
      const fraction = answerFraction(q, chosen);
      let correct;
      if (q.type === 'multi') {
        correct = Array.isArray(chosen) && chosen.length === q.answer.length
          && q.answer.every(function (k) { return chosen.indexOf(k) >= 0; });
      } else {
        correct = chosen === q.answer;
      }
      return {
        id: q.id,
        title: q.title,
        type: q.type,
        chosen: q.type === 'multi' ? (Array.isArray(chosen) ? chosen.slice() : []) : chosen,
        answer: q.type === 'multi' ? q.answer.slice() : q.answer,
        fraction: fraction,
        correct: correct
      };
    });

    const perQScore = cd.scoring.questionScore / qs.length;
    const questionPoints = perQ.reduce(function (sum, x) { return sum + x.fraction * perQScore; }, 0);
    const timeGrade = timeGradeOf(state, cd);
    const ratio = TIME_GRADE_RATIO[timeGrade] !== undefined ? TIME_GRADE_RATIO[timeGrade] : 0.2;
    const timePoints = cd.scoring.timeScore * ratio;
    const keyList = cd.solution.keyEvidence || [];
    const keyFound = keyList.filter(function (id) { return hasEvidence(state, id); }).length;
    const evidencePoints = keyList.length
      ? cd.scoring.evidenceScore * (keyFound / keyList.length)
      : cd.scoring.evidenceScore;

    const total = Math.round(questionPoints + timePoints + evidencePoints);
    let grade = 'C';
    const bands = cd.scoring.gradeBands || [];
    for (let i = 0; i < bands.length; i++) {
      if (total >= bands[i].min) { grade = bands[i].grade; break; }
    }

    const savedAnswers = {};
    qs.forEach(function (q) {
      savedAnswers[q.id] = q.type === 'multi'
        ? (Array.isArray(answers[q.id]) ? answers[q.id].slice() : [])
        : answers[q.id];
    });

    state.phase = 'closed';
    state.reportDraft = savedAnswers;
    state.clock = getClock(state);
    state.result = {
      total: total,
      grade: grade,
      clock: state.clock,
      timeGrade: timeGrade,
      questionPoints: round1(questionPoints),
      timePoints: round1(timePoints),
      evidencePoints: round1(evidencePoints),
      keyEvidenceFound: keyFound,
      keyEvidenceTotal: keyList.length,
      questions: perQ
    };
    return { ok: true, result: state.result };
  }

  function getReplay(state, cd) {
    const evFound = [];
    const evMissed = [];
    (cd.evidences || []).forEach(function (e) {
      (hasEvidence(state, e.id) ? evFound : evMissed).push(e.id);
    });
    const infFound = [];
    const infMissed = [];
    (cd.inferences || []).forEach(function (inf) {
      const hit = state && state.inferences && state.inferences[inf.id];
      (hit ? infFound : infMissed).push(inf.id);
    });
    return {
      result: state ? state.result : null,
      foundEvidence: evFound,
      missedEvidence: evMissed,
      foundInferences: infFound,
      missedInferences: infMissed
    };
  }

  const api = {
    STATE_VERSION: STATE_VERSION,
    allRoleIds: allRoleIds,
    resolveRoles: resolveRoles,
    getLocation: getLocation,
    getHotspot: getHotspot,
    findHotspot: findHotspot,
    getEvidence: getEvidence,
    getSuspect: getSuspect,
    getRole: getRole,
    roleName: roleName,
    getInterrogation: getInterrogation,
    getInference: getInference,
    hasRoomFlow: hasRoomFlow,
    conditionMet: conditionMet,
    conditionsMet: conditionsMet,
    conditionLabel: conditionLabel,
    hotspotVisible: hotspotVisible,
    visibleHotspots: visibleHotspots,
    letterVisible: letterVisible,
    visibleLetters: visibleLetters,
    roomConditions: roomConditions,
    roomLockInfo: roomLockInfo,
    locationUnlocked: locationUnlocked,
    suspectLockInfo: suspectLockInfo,
    suspectUnlocked: suspectUnlocked,
    createState: createState,
    normalizeState: normalizeState,
    sumTimeOps: sumTimeOps,
    getClock: getClock,
    addTimeOp: addTimeOp,
    hasEvidence: hasEvidence,
    addEvidence: addEvidence,
    hasItem: hasItem,
    addItem: addItem,
    hasFlag: hasFlag,
    getDoor: getDoor,
    doorStatus: doorStatus,
    applyDoorItem: applyDoorItem,
    solveDoorCode: solveDoorCode,
    isTimedOut: isTimedOut,
    moveTo: moveTo,
    searchHotspot: searchHotspot,
    solvePuzzle: solvePuzzle,
    questionRequiresMissing: questionRequiresMissing,
    getInterrogationStatus: getInterrogationStatus,
    askQuestion: askQuestion,
    makeInference: makeInference,
    answerFraction: answerFraction,
    validateReportAnswers: validateReportAnswers,
    timeGradeOf: timeGradeOf,
    submitReport: submitReport,
    getReplay: getReplay
  };

  if (root) root.CDG = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
