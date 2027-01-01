#!/usr/bin/env node
'use strict';

/**
 * 章节数据静态校验 + 可解性推演（纯 Node，不依赖 DOM）
 * 用法：node escape-room/check-chapter.js
 * 也被 escape-room/test-core.js 复用。
 */

const path = require('path');

function walkCond(cond, cb) {
  if (cond == null) return;
  if (Array.isArray(cond)) { cond.forEach(function (c) { walkCond(c, cb); }); return; }
  if (typeof cond === 'string') { cb('flag', cond); return; }
  if (cond.all) walkCond(cond.all, cb);
  if (cond.any) walkCond(cond.any, cb);
  ['flag', 'notFlag'].forEach(function (k) { if (cond[k]) cb('flag', cond[k]); });
  ['solved', 'notSolved'].forEach(function (k) { if (cond[k]) cb('puzzle', cond[k]); });
  ['has', 'notHas'].forEach(function (k) { if (cond[k]) cb('item', cond[k]); });
  if (cond.taken) cb('taken', cond.taken);
}

function checkLights(p) {
  const errors = [];
  if (p.kind !== 'lights') return errors;
  const n = p.count || (p.initial && p.initial.length) || 0;
  if (!n || !Array.isArray(p.initial) || p.initial.length !== n) errors.push(p.id + ': initial 长度与 count 不一致');
  if (!Array.isArray(p.target) || p.target.length !== n) errors.push(p.id + ': target 长度与 count 不一致');
  if (errors.length) return errors;
  const start = p.initial.join(''), goal = p.target.join('');
  const prev = new Map();
  const q = [p.initial.slice()];
  prev.set(start, { from: null, press: -1 });
  let found = null;
  while (q.length) {
    const cur = q.shift();
    const key = cur.join('');
    if (key === goal) { found = cur; break; }
    for (let i = 0; i < n; i++) {
      const nxt = cur.slice();
      for (let j = i - 1; j <= i + 1; j++) if (j >= 0 && j < n) nxt[j] = nxt[j] ? 0 : 1;
      const nk = nxt.join('');
      if (!prev.has(nk)) { prev.set(nk, { from: key, press: i }); q.push(nxt); }
    }
  }
  if (!found) { errors.push(p.id + ': 灯谜无解（initial 无法到达 target）'); return errors; }
  const pathPresses = [];
  let k = goal;
  while (k !== start) { const rec = prev.get(k); pathPresses.unshift(rec.press); k = rec.from; }
  p._shortestSolution = pathPresses;
  // 验证提示 3 里给出的拨动方案
  const h3 = (p.hints && p.hints[2]) || '';
  const nums = (h3.match(/第\s*(\d+)\s*盏/g) || []).map(function (s) { return parseInt(s.replace(/\D/g, ''), 10) - 1; });
  if (nums.length) {
    const arr = p.initial.slice();
    nums.forEach(function (i) { for (let j = i - 1; j <= i + 1; j++) if (j >= 0 && j < n) arr[j] = arr[j] ? 0 : 1; });
    if (arr.join('') !== goal) errors.push(p.id + ': 提示 3 给出的拨动方案 [' + nums.join(',') + '] 不能到达 target（最短解为 [' + pathPresses.join(',') + ']）');
  }
  return errors;
}

function checkChapter(chapter, ESState) {
  const errors = [];
  const warnings = [];
  const rooms = chapter.rooms || {};
  const puzzles = chapter.puzzles || {};
  const items = chapter.items || {};
  const cutscenes = chapter.cutscenes || {};
  const recipes = chapter.useItems || [];

  /* ---------- 1. 引用完整性 ---------- */
  const puzzleRefs = new Set();
  const flagProducers = new Set();
  const flagConsumers = new Set();
  const itemProducers = new Set(); // 初始 / 拾取 / 奖励
  const itemConsumers = new Set();
  Object.keys(items).forEach(function (id) { if (items[id].initial) itemProducers.add(id); });

  function scanEffects(effects, where) {
    (effects || []).forEach(function (e) {
      if (!e) return;
      if (e.flag) flagProducers.add(e.flag);
      if (e.cutscene && !cutscenes[e.cutscene]) errors.push(where + ': 引用了不存在的过场 ' + e.cutscene);
      (e.addItems || []).forEach(function (it) {
        if (!items[it]) errors.push(where + ': addItems 引用了不存在的道具 ' + it);
        else itemProducers.add(it);
      });
      (e.removeItems || []).forEach(function (it) {
        if (!items[it]) errors.push(where + ': removeItems 引用了不存在的道具 ' + it);
        else itemConsumers.add(it);
      });
    });
  }
  function scanCond(cond, where) {
    walkCond(cond, function (kind, v) {
      if (kind === 'flag') flagConsumers.add(v);
      if (kind === 'puzzle' && !puzzles[v]) errors.push(where + ': 条件引用了不存在的谜题 ' + v);
      if (kind === 'item' && !items[v]) errors.push(where + ': 条件引用了不存在的道具 ' + v);
    });
  }

  Object.keys(rooms).forEach(function (rid) {
    const room = rooms[rid];
    (room.objects || []).forEach(function (o) {
      const where = rid + '.' + o.id;
      if (o.item) {
        if (!items[o.item]) errors.push(where + ': 道具不存在 ' + o.item);
        else itemProducers.add(o.item);
      }
      if (o.puzzle) {
        if (!puzzles[o.puzzle]) errors.push(where + ': 谜题不存在 ' + o.puzzle);
        else puzzleRefs.add(o.puzzle);
      }
      if (o.kind === 'solo' && !rooms[o.scene]) errors.push(where + ': 单线场景不存在 ' + o.scene);
      if (o.scene && room.access === 'group' && !(room.soloEntrances || []).some(function (e) { return e.scene === o.scene; })) {
        errors.push(where + ': soloEntrances 中缺少 ' + o.scene);
      }
      if (o.visibleIf) scanCond(o.visibleIf, where + '.visibleIf');
      (o.texts || []).forEach(function (t, i) { if (t['if']) scanCond(t['if'], where + '.texts[' + i + ']'); });
    });
    (room.soloEntrances || []).forEach(function (e, i) {
      if (!rooms[e.scene]) errors.push(rid + '.soloEntrances[' + i + ']: 场景不存在 ' + e.scene);
      if (e.requires) scanCond(e.requires, rid + '.soloEntrances[' + i + ']');
    });
    if (room.exit) {
      if (room.exit.soloReturn) {
        if (room.access !== 'solo') errors.push(rid + ': 只有 solo 场景可以有 soloReturn 出口');
      } else if (room.exit.to && !rooms[room.exit.to]) {
        errors.push(rid + '.exit: 目标房间不存在 ' + room.exit.to);
      }
      if (room.exit.requires) scanCond(room.exit.requires, rid + '.exit');
    } else if (rid !== chapter.finalRoom) {
      warnings.push(rid + ': 没有出口');
    }
    if (room.back) {
      const bk = room.back;
      if (!bk.to || !rooms[bk.to]) {
        errors.push(rid + '.back: 目标房间不存在 ' + bk.to);
      } else if (rid === 'r1' || bk.to === room.id) {
        errors.push(rid + '.back: 目标房间不合法 ' + bk.to);
      } else {
        const prev = rooms[bk.to];
        if (!prev.exit || prev.exit.to !== rid) errors.push(rid + '.back: 上一间 ' + bk.to + ' 的出口并不通向 ' + rid);
      }
      if (room.exit && room.exit.to === bk.to) errors.push(rid + '.back: 与出口目标相同 ' + bk.to);
      if (!bk.zone || typeof bk.zone.x !== 'number' || typeof bk.zone.z !== 'number' || !(bk.zone.r > 0)) errors.push(rid + '.back: 缺少有效 zone');
      if (bk.requires) scanCond(bk.requires, rid + '.back');
      if (room.exit && room.exit.zone && bk.zone) {
        const dx = room.exit.zone.x - bk.zone.x, dz = room.exit.zone.z - bk.zone.z;
        if (Math.sqrt(dx * dx + dz * dz) < room.exit.zone.r + bk.zone.r) errors.push(rid + '.back: 与出口 zone 重叠');
      }
    }
  });

  Object.keys(puzzles).forEach(function (pid) {
    const p = puzzles[pid];
    if (p.id !== pid) errors.push('puzzles.' + pid + ': id 字段不一致（' + p.id + '）');
    if (!puzzleRefs.has(pid) && !recipes.some(function (r) { return r.puzzle === pid; })) {
      errors.push('puzzles.' + pid + ': 没有被任何机关或配方引用，无法触发');
    }
    if (p.requires) scanCond(p.requires, 'puzzle.' + pid + '.requires');
    scanEffects(p.onSolve, 'puzzle.' + pid + '.onSolve');
    if (!Array.isArray(p.hints) || p.hints.length < 3) errors.push('puzzle.' + pid + ': 提示不足 3 条');
    (p.hints || []).forEach(function (h, i) { if (!h || typeof h !== 'string') errors.push('puzzle.' + pid + '.hints[' + i + '] 为空'); });
    if (p.kind === 'code') {
      if (!/^\d+$/.test(String(p.code || ''))) errors.push('puzzle.' + pid + ': 数字锁密码必须是纯数字');
      if (p.length && String(p.code).length !== p.length) errors.push('puzzle.' + pid + ': 密码长度与 length 不一致');
      if (p.hints && p.hints[2] && p.hints[2].indexOf(String(p.code)) < 0) warnings.push('puzzle.' + pid + ': 第 3 条提示未直接给出密码 ' + p.code);
    }
    if (p.kind === 'sequence') {
      const ids = (p.options || []).map(function (o) { return o.id; });
      if (!Array.isArray(p.order) || p.order.length === 0) errors.push('puzzle.' + pid + ': order 为空');
      (p.order || []).forEach(function (id) { if (ids.indexOf(id) < 0) errors.push('puzzle.' + pid + ': order 引用了不存在的选项 ' + id); });
      if (new Set(p.order).size !== p.order.length) errors.push('puzzle.' + pid + ': order 有重复项');
    }
    if (p.kind === 'place') {
      const slotIds = (p.slots || []).map(function (s) { return s.id; });
      const chipIds = (p.chips || []).map(function (c) { return c.id; });
      slotIds.forEach(function (s) {
        if (!p.mapping || !chipIds.includes(p.mapping[s])) errors.push('puzzle.' + pid + ': mapping[' + s + '] 不是有效物件');
      });
      chipIds.forEach(function (c) {
        const cdef = p.chips.find(function (x) { return x.id === c; });
        if (cdef && cdef.item && !items[cdef.item]) errors.push('puzzle.' + pid + ': 物件 ' + c + ' 引用了不存在的道具 ' + cdef.item);
        if (cdef && cdef.item) itemConsumers.add(cdef.item);
      });
      const used = new Set(Object.values(p.mapping || {}));
      if (used.size !== chipIds.length) errors.push('puzzle.' + pid + ': 物件数量与槽位数不一致');
    }
    const lerrs = checkLights(p);
    lerrs.forEach(function (e) { errors.push(e); });
  });

  recipes.forEach(function (r, i) {
    const where = 'useItems[' + i + ']';
    if (!items[r.item]) errors.push(where + ': 道具不存在 ' + r.item);
    itemConsumers.add(r.item);
    if (r.consume) itemConsumers.add(r.item);
    if (r.puzzle && !puzzles[r.puzzle]) errors.push(where + ': 谜题不存在 ' + r.puzzle);
    if (r.requires) scanCond(r.requires, where + '.requires');
    scanEffects(r.effects, where + '.effects');
    let found = false;
    Object.keys(rooms).forEach(function (rid) {
      if ((rooms[rid].objects || []).some(function (o) { return o.id === r.target; })) found = true;
    });
    if (!found) errors.push(where + ': 目标物体不存在 ' + r.target);
  });

  // 每个谜题的解谜效果都要实际改变状态/给道具/过场/结局
  Object.keys(puzzles).forEach(function (pid) {
    const p = puzzles[pid];
    const hasEffect = (p.onSolve || []).some(function (e) {
      return e && (e.flag || (e.addItems && e.addItems.length) || e.cutscene || e.toast || e.ending);
    });
    if (!hasEffect) warnings.push('puzzle.' + pid + ': onSolve 没有任何效果');
  });

  // 旗标 / 道具一致性
  flagConsumers.forEach(function (f) {
    if (!flagProducers.has(f)) errors.push('条件引用了从未产生的旗标: ' + f);
  });
  Object.keys(items).forEach(function (it) {
    if (!itemProducers.has(it)) errors.push('道具 ' + it + ' 没有任何获取途径（初始/拾取/奖励）');
  });

  /* ---------- 2. 用状态机推演全章节可解性 ---------- */
  const sim = simulate(chapter, ESState);
  if (!sim.ok) errors.push('可解性推演失败：' + sim.reason);
  errors.push.apply(errors, sim.errors || []);

  return {
    ok: errors.length === 0,
    errors: errors,
    warnings: warnings,
    steps: sim.steps || [],
    finalState: sim.state || null,
    lightsSolutions: Object.keys(puzzles).filter(function (k) { return puzzles[k]._shortestSolution; })
      .map(function (k) { return { id: k, presses: puzzles[k]._shortestSolution }; })
  };
}

function simulate(chapter, ESState) {
  const errors = [];
  let state = ESState.newState(chapter, { startedAt: 1700000000000 });
  const steps = [];
  let guard = 0;
  const visited = new Set([ESState.viewerScene(state, 'local')]);
  const visitedSolo = new Set();
  function sceneNow() { return ESState.viewerScene(state, 'local'); }
  function sig(s) { return JSON.stringify([s.room, s.solo, s.flags, s.solved, s.taken, s.inventory, s.phase]); }
  function apply(action, label) {
    const res = ESState.reduce(state, action, chapter);
    if (!res.ok) return false;
    if (res.state && sig(res.state) !== sig(state)) {
      state = res.state;
      visited.add(sceneNow());
      steps.push(label || action.type);
      return true;
    }
    return false;
  }
  function drainRoom() {
    while (guard < 500) {
      guard++;
      let progressed = false;
      const roomId = sceneNow();
      const room = chapter.rooms[roomId];
      const objs = (room.objects || []).filter(function (o) { return ESState.objectVisible(o, state); });
      // 1) 拾取 / 查看
      for (const o of objs) {
        if (o.kind === 'item') { if (apply({ type: 'interact', id: o.id }, 'pickup:' + o.id)) progressed = true; }
      }
      // 2) 道具使用配方
      for (const o of objs) {
        for (const item of state.inventory.slice()) {
          const rec = (chapter.useItems || []).find(function (r) { return r.item === item && r.target === o.id; });
          if (!rec) continue;
          if (rec.puzzle && state.solved[rec.puzzle]) continue;
          if (apply({ type: 'useItem', item: item, target: o.id }, 'use:' + item + '->' + o.id)) progressed = true;
        }
      }
      // 3) 装置谜题
      for (const o of objs) {
        if (!o.puzzle) continue;
        const p = chapter.puzzles[o.puzzle];
        if (!p || state.solved[p.id]) continue;
        if (p.kind === 'item') continue;
        if (!ESState.cond(p.requires, state)) continue;
        if (apply({ type: 'solvePuzzle', puzzle: p.id }, 'solve:' + p.id)) progressed = true;
      }
      // 4) 单人通道：每个 solo 场景只进一次，处理完即离开
      if (!state.solo) {
        for (const o of objs) {
          if (o.kind !== 'solo' || visitedSolo.has(o.scene)) continue;
          if (apply({ type: 'interact', id: o.id }, 'enterSolo:' + o.scene)) { visitedSolo.add(o.scene); progressed = true; break; }
        }
      } else {
        const sroom = chapter.rooms[sceneNow()];
        if (sroom && sroom.exit && sroom.exit.soloReturn) {
          if (apply({ type: 'leaveSolo' }, 'leaveSolo')) progressed = true;
        }
      }
      if (!progressed) break;
    }
  }
  function takeExit() {
    const roomId = sceneNow();
    const room = chapter.rooms[roomId];
    const ex = room && room.exit;
    if (!ex || ex.soloReturn || !ex.to) return false;
    if (state.solo) {
      if (apply({ type: 'leaveSolo' }, 'leaveSolo')) return true;
      return false;
    }
    if (ex.requires && !ESState.cond(ex.requires, state)) return false;
    return apply({ type: 'enterRoom', room: ex.to, viaExit: true }, 'exit:' + roomId + '->' + ex.to);
  }

  for (let hop = 0; hop < 12; hop++) {
    drainRoom();
    if (state.phase === 'ended') break;
    if (!takeExit()) break;
  }
  drainRoom();

  const unsolved = Object.keys(chapter.puzzles).filter(function (pid) { return !state.solved[pid]; });
  if (state.phase !== 'ended') errors.push('推演结束但未通关（phase=' + state.phase + '，当前房间 ' + sceneNow() + '，未解谜题：' + (unsolved.join(',') || '无') + '）');
  if (unsolved.length) errors.push('以下谜题在推演中未解开: ' + unsolved.join(', '));
  const endingPuzzle = Object.keys(chapter.puzzles).find(function (pid) {
    return (chapter.puzzles[pid].onSolve || []).some(function (e) { return e && e.ending; });
  });
  if (endingPuzzle && !state.solved[endingPuzzle]) errors.push('最终机关 ' + endingPuzzle + ' 未解开');
  const unvisited = Object.keys(chapter.rooms).filter(function (r) { return !visited.has(r); });
  if (unvisited.length) {
    errors.push('推演中未进入的房间: ' + unvisited.join(', '));
  }
  return { ok: errors.length === 0, reason: errors[0] || '', errors: errors, steps: steps, state: state, visited: Array.from(visited) };
}

module.exports = { checkChapter: checkChapter, checkLights: checkLights, simulate: simulate };

if (require.main === module) {
  const fs = require('fs');
  const ESState = require(path.join(__dirname, 'state.js'));
  const files = process.argv.slice(2).length
    ? process.argv.slice(2)
    : fs.readdirSync(__dirname).filter(function (f) { return /^chapter-\d+-.*\.js$/.test(f); }).sort();
  let failed = 0;
  files.forEach(function (f) {
    const chapter = require(path.join(__dirname, f));
    const r = checkChapter(chapter, ESState);
    console.log('== 密室逃脱·' + chapter.title + ' 章节校验 ==');
    if (r.warnings.length) { console.log('警告 ' + r.warnings.length + ' 条：'); r.warnings.forEach(function (w) { console.log('  ! ' + w); }); }
    if (r.lightsSolutions.length) {
      console.log('灯谜最短解：' + r.lightsSolutions.map(function (x) { return x.id + ' → [' + x.presses.join(', ') + ']'; }).join('; '));
    }
    console.log('推演步骤 ' + r.steps.length + ' 步：' + r.steps.join(' → '));
    if (r.finalState) {
      const res = r.finalState.result || {};
      console.log('终局：phase=' + r.finalState.phase + '，得分 ' + res.score + '，评级 ' + res.grade);
    }
    if (!r.ok) {
      failed++;
      console.log('校验失败 ' + r.errors.length + ' 项：');
      r.errors.forEach(function (e) { console.log('  ✗ ' + e); });
    } else {
      console.log('全部通过 ✓' + (r.warnings.length ? '（有 ' + r.warnings.length + ' 条警告）' : ''));
    }
    console.log('');
  });
  if (failed) process.exit(1);
}
