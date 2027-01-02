#!/usr/bin/env node
'use strict';

/**
 * test-online.js — 密室逃脱·纸新娘 联机逻辑单测（纯 Node，vm 加载 online.js）
 * 覆盖：同步 hooks（mergeState / statusFor / drift / beforeWaitingPush）、
 *       全员同意进房（vote + finalize）、单人夹道占位与离席收敛、
 *       本地动作桥接（decorateExit / handleExitClick / dispatchLocal）、建房/加入、关闭清理、结局事件。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const chapter = require(path.join(__dirname, 'chapter-001-paper-bride.js'));
const ESState = require(path.join(__dirname, 'state.js'));

let passed = 0;
let failed = 0;
const failures = [];
const tests = [];

function test(name, fn) {
  tests.push({ name: name, fn: fn });
}
function section(title) { tests.push({ section: title }); }

function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

function must(s, action) {
  const r = ESState.reduce(s, action, chapter);
  assert.strictEqual(r.ok, true, '期望成功：' + JSON.stringify(action) + ' -> ' + JSON.stringify(r.events));
  return r.state;
}
function fresh() {
  const s = ESState.newState(chapter, { startedAt: 1000 });
  s.flags['visited_' + chapter.startRoom] = true;
  return s;
}
function r1Unlocked() {
  let s = fresh();
  s = must(s, { type: 'interact', id: 'o_r1_matches' });
  s = must(s, { type: 'useItem', item: 'yanghuo', target: 'o_r1_candle' });
  s = must(s, { type: 'solvePuzzle', puzzle: 'p1_2' });
  s = must(s, { type: 'useItem', item: 'tongyaoshi', target: 'o_r1_door' });
  return s;
}
function r3ForPassage() {
  let s = r1Unlocked();
  s = must(s, { type: 'enterRoom', room: 'r2', viaExit: true });
  s = must(s, { type: 'solvePuzzle', puzzle: 'p2_1' });
  s = must(s, { type: 'solvePuzzle', puzzle: 'p2_2' });
  s = must(s, { type: 'useItem', item: 'yinjiandao', target: 'o_r2_chest' });
  s = must(s, { type: 'enterRoom', room: 'r3', viaExit: true });
  s = must(s, { type: 'solvePuzzle', puzzle: 'p3_1' });
  s = must(s, { type: 'useItem', item: 'zhusha', target: 'o_r3_guard' });
  return s;
}

function twoSeats() {
  return [{ seatIndex: 0, name: '甲' }, { seatIndex: 1, name: '乙' }];
}

function createHarness(opts) {
  opts = opts || {};
  const logs = {
    toasts: [], pushes: [], enterRoom: [], startGame: [], startWithState: [],
    events: [], leave: 0, onlineStart: [], onlineEnd: [], toLanding: 0, doExit: 0,
    createRoom: null, joinRoom: null
  };
  let capturedHooks = null;
  let capturedOpts = null;

  const syncApi = {
    roomCode: opts.roomCode === undefined ? '1234' : opts.roomCode,
    seat: opts.seat == null ? 0 : opts.seat,
    host: opts.isHost !== false,
    status: opts.status || 'waiting',
    seats: clone(opts.seats || [{ seatIndex: 0, name: '甲' }]),
    pushState: function (st) {
      const snap = clone(st);
      logs.pushes.push(snap);
      return Promise.resolve({ ok: true, state: snap });
    },
    enterRoom: function (info) {
      logs.enterRoom.push(info);
      syncApi.roomCode = info.code || syncApi.roomCode || '1234';
      syncApi.seat = info.seat;
      syncApi.host = !!info.isHost;
      syncApi.status = info.status || syncApi.status;
      if (info.row && info.row.seats) syncApi.seats = clone(info.row.seats);
      if (capturedHooks && capturedHooks.onSetup) capturedHooks.onSetup({ seat: info.seat, name: info.name, isHost: !!info.isHost });
    },
    startGame: function (st) {
      logs.startGame.push(clone(st));
      syncApi.status = 'playing';
      return Promise.resolve(true);
    },
    leave: function () { logs.leave++; return Promise.resolve(); },
    tryRestore: function () { return Promise.resolve(false); },
    stamp: function (base, rev, extra) {
      const o = Object.assign({}, base, extra || {});
      o.rev = rev; o._ts = Date.now(); o._pushId = 'p' + rev;
      return o;
    },
    getRoomCode: function () { return syncApi.roomCode; },
    getSeat: function () { return syncApi.seat; },
    isHost: function () { return syncApi.host; },
    getStatus: function () { return syncApi.status; },
    getSeats: function () { return syncApi.seats; }
  };

  const ESUI = {
    toast: function (t) { logs.toasts.push(String(t)); },
    getOnlineBox: function () { return null; },
    setPlayers: function () {},
    showClue: function () {},
    showEnding: function () {},
    playCutscene: function () {}
  };

  const App = {
    chapter: chapter,
    actor: 'local',
    state: null,
    selectedItem: null,
    lastExitSig: '',
    getState: function () { return App.state; },
    startWithState: function (st, o) {
      logs.startWithState.push({ room: st.room, actor: o && o.actor });
      App.state = clone(st);
      App.actor = (o && o.actor) || 'local';
    },
    applyState: function (st, events, o) {
      var evs = clone(events || []);
      evs.forEach(function (ev) { if (ev && ev.type === 'toast') logs.toasts.push(String(ev.text)); });
      logs.events.push({ source: 'applyState', events: evs, fromRemote: !!(o && o.fromRemote) });
      if (st) App.state = clone(st);
    },
    handleResult: function (res, o) {
      if (res && res.ok && res.state) App.state = clone(res.state);
      var evs = clone((res && res.events) || []);
      evs.forEach(function (ev) { if (ev && ev.type === 'toast') logs.toasts.push(String(ev.text)); });
      logs.events.push({ source: 'handleResult', events: evs, fromRemote: !!(o && o.fromRemote) });
      if (res && !res.ok) logs.lastHandledFail = true;
    },
    doExit: function () { logs.doExit++; },
    toLanding: function () { logs.toLanding++; }
  };

  const sandbox = {
    console: { log: function () {}, warn: function () {}, error: function () {} },
    JSON: JSON, Math: Math, Date: Date, Promise: Promise,
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    URLSearchParams: URLSearchParams,
    ESState: ESState,
    ES_CHAPTERS: { 'paper-bride': chapter },
    ESUI: ESUI,
    ESApp: App,
    ONLINE_NET: {
      room: {
        createRoom: function (name, st, status) {
          logs.createRoom = { name: name, state: clone(st), status: status };
          return Promise.resolve(opts.createCode || '4321');
        },
        joinRoom: function (code, name) {
          logs.joinRoom = { code: code, name: name };
          if (opts.joinReject) return Promise.reject(new Error(opts.joinReject));
          return Promise.resolve(clone(opts.joinResult || {
            seatIndex: 1,
            room: { status: 'waiting', seats: [{ seatIndex: 0, name: '甲' }, { seatIndex: 1, name: '乙' }] }
          }));
        },
        fullId: function (code) { return 'ms-' + code; },
        netErrorText: function (e, fb) { return fb; }
      }
    },
    OnlineSDK: {
      createSyncController: function (o) {
        capturedOpts = o;
        capturedHooks = o.hooks;
        return syncApi;
      }
    },
    localStorage: {
      _m: {},
      getItem: function (k) { return this._m[k] || null; },
      setItem: function (k, v) { this._m[k] = String(v); }
    },
    location: { search: opts.search || '' },
    document: { getElementById: function () { return null; } },
    BG: {
      onlineStart: function (n) { logs.onlineStart.push(n); },
      onlineEnd: function (r) { logs.onlineEnd.push(r); }
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(__dirname, 'online.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'online.js' });
  sandbox.ESOnline.init(App);

  return {
    App: App, logs: logs, sandbox: sandbox, ESOnline: sandbox.ESOnline,
    sync: syncApi, hooks: capturedHooks, syncOpts: capturedOpts
  };
}

function startPlaying(h, state, opts) {
  opts = opts || {};
  if (opts.seat != null) h.sync.seat = opts.seat;
  if (opts.host != null) h.sync.host = opts.host;
  if (opts.seats) h.sync.seats = clone(opts.seats);
  h.sync.status = 'playing';
  h.hooks.onState(clone(state), { status: 'playing' });
}

/* ================================================================ */
section('A. 初始化与状态映射');

test('init 挂载 App.online 桥接与 sync hooks', function () {
  const h = createHarness();
  assert.ok(h.App.online && typeof h.App.online.active === 'function');
  ['dispatchLocal', 'decorateExit', 'handleExitClick', 'seatName', 'leaveIfNeeded'].forEach(function (k) {
    assert.strictEqual(typeof h.App.online[k], 'function', '缺少 App.online.' + k);
  });
  assert.strictEqual(h.syncOpts.roomClient, h.sandbox.ONLINE_NET.room);
  assert.strictEqual(h.syncOpts.sessionKey, 'escape-room-online');
  assert.strictEqual(h.syncOpts.waitingDebounceMs, 160);
  ['getState', 'mergeState', 'canRestoreRow', 'checkHostDrift', 'checkOwnMismatch', 'beforeWaitingPush', 'statusFor',
    'onWaiting', 'onState', 'onClosed', 'onSeatLeft', 'onPushApplied', 'onBeforeLeave',
    'getPending', 'normalizePending', 'makeWaitingState'].forEach(function (k) {
    assert.strictEqual(typeof h.hooks[k], 'function', '缺少 hook ' + k);
  });
});

test('canRestoreRow：仅恢复当前章节的会话，跳过其他章节遗留会话', function () {
  const h = createHarness();
  const ok = h.hooks.canRestoreRow;
  assert.strictEqual(ok({ state: fresh() }), true);
  assert.strictEqual(ok({ state: { schema: 1, chapterId: 'paper-bride', pending: { chapterId: 'paper-bride' }, waiting: true } }), true);
  assert.strictEqual(ok({ state: { phase: 'playing', chapterId: 'midnight-upload', room: 's1' } }), false);
  assert.strictEqual(ok({ state: { schema: 1, chapterId: 'paper-bride', pending: { chapterId: 'night-theatre' }, waiting: true } }), false);
  assert.strictEqual(ok({ state: null, status: 'waiting' }), true);
  assert.strictEqual(ok(null), true);
});

test('onState / onPushApplied：忽略其他章节的状态，不进入错误章节场景', function () {
  const h = createHarness();
  startPlaying(h, fresh());
  const before = h.logs.startWithState.length;
  const beforeEvents = h.logs.events.length;
  h.hooks.onState({ phase: 'playing', chapterId: 'midnight-upload', room: 's1' }, { status: 'playing' });
  assert.strictEqual(h.logs.startWithState.length, before);
  assert.strictEqual(h.logs.events.length, beforeEvents);
  const h2 = createHarness({ status: 'waiting' });
  h2.hooks.onPushApplied({ phase: 'playing', chapterId: 'midnight-upload', room: 's1' }, 'playing');
  assert.strictEqual(h2.logs.startWithState.length, 0);
  assert.strictEqual(h2.ESOnline.isPlaying(), false);
});

test('statusFor：无 phase=waiting，playing=playing，ended=finished', function () {
  const h = createHarness();
  const sf = h.hooks.statusFor;
  assert.strictEqual(sf(null), 'waiting');
  assert.strictEqual(sf({ schema: 1 }), 'waiting');
  assert.strictEqual(sf({ phase: 'playing' }), 'playing');
  assert.strictEqual(sf({ phase: 'ended' }), 'finished');
});

test('等待态 hooks：pending 规范化与 makeWaitingState', function () {
  const h = createHarness();
  assert.deepStrictEqual(clone(h.hooks.getPending({})), { chapterId: 'paper-bride' });
  assert.deepStrictEqual(clone(h.hooks.normalizePending(null, { chapterId: 'x' })), { chapterId: 'paper-bride' });
  const ws = h.hooks.makeWaitingState({ chapterId: 'paper-bride' }, 1, 2);
  assert.strictEqual(ws.waiting, true);
  assert.strictEqual(ws.seat, 2);
  assert.strictEqual(ws.rev, 1);
  assert.strictEqual(ws.chapterId, 'paper-bride');
  assert.ok(!ws.phase, '等待态不应带 phase');
});

test('beforeWaitingPush：房主本地无 phase 且远端有 phase 时拒绝覆盖', function () {
  const h = createHarness();
  const remote = { phase: 'playing', room: 'r1' };
  const r = h.hooks.beforeWaitingPush({ schema: 1 }, remote, { isHost: true });
  assert.ok(r && r.ok === false && r.state === remote);
  assert.strictEqual(h.hooks.beforeWaitingPush({ phase: 'playing' }, remote, { isHost: true }), null);
  assert.strictEqual(h.hooks.beforeWaitingPush({ schema: 1 }, remote, { isHost: false }), null);
});

/* ================================================================ */
section('B. mergeState 合并策略');

test('flags/solved/taken 取并集；inventory 按章节道具顺序取并集；不修改入参', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = fresh();
  local.flags.r1_candle_lit = true;
  local.solved.p1_1 = true;
  local.taken.o_r1_matches = true;
  local.inventory = ['xitie', 'yanghuo'];
  const remote = fresh();
  remote.solved.p1_2 = true;
  remote.taken.o_r1_box = true;
  remote.inventory = ['tongyaoshi', 'xitie'];
  const lSnap = clone(local), rSnap = clone(remote);
  const out = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.strictEqual(out.flags.r1_candle_lit, true);
  assert.strictEqual(out.solved.p1_1, true);
  assert.strictEqual(out.solved.p1_2, true);
  assert.strictEqual(out.taken.o_r1_matches, true);
  assert.strictEqual(out.taken.o_r1_box, true);
  const itemOrder = Object.keys(chapter.items);
  const expected = itemOrder.filter(function (id) { return ['xitie', 'yanghuo', 'tongyaoshi'].indexOf(id) >= 0; });
  assert.deepStrictEqual(clone(out.inventory), expected);
  assert.deepStrictEqual(local, lSnap, 'mergeState 不应修改 local');
  assert.deepStrictEqual(remote, rSnap, 'mergeState 不应修改 remote');
});

test('已消耗道具（铜钥匙）合并不复活，未消耗道具保留', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = fresh(); local.flags.r1_door_open = true; local.inventory = ['xitie', 'yanghuo', 'hunyue_shang'];
  const remote = fresh(); remote.inventory = ['xitie', 'yanghuo', 'tongyaoshi', 'hunyue_shang'];
  const out = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.ok(out.inventory.indexOf('tongyaoshi') < 0, '已开门时铜钥匙不应复活');
  assert.ok(out.inventory.indexOf('yanghuo') >= 0 && out.inventory.indexOf('xitie') >= 0);
  const outRev = h.hooks.mergeState(remote, local, { seat: 1, isHost: false });
  assert.ok(outRev.inventory.indexOf('tongyaoshi') < 0, '反向合并同样不应复活铜钥匙');
  // 尚未开门时保留钥匙
  const a = fresh(); a.inventory = ['xitie', 'tongyaoshi'];
  const b = fresh(); b.inventory = ['xitie'];
  assert.ok(h.hooks.mergeState(a, b, { seat: 0, isHost: true }).inventory.indexOf('tongyaoshi') >= 0);
});

test('stats：startedAt 取最早、endedAt 取最大、hints 逐题 max、wrongCodes max', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = fresh();
  local.stats = { startedAt: 2000, endedAt: 0, hints: { p1_1: 2, p1_2: 0 }, wrongCodes: 1 };
  const remote = fresh();
  remote.stats = { startedAt: 1000, endedAt: 0, hints: { p1_1: 1, p2_1: 3 }, wrongCodes: 2 };
  const out = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.strictEqual(out.stats.startedAt, 1000);
  assert.strictEqual(out.stats.wrongCodes, 2);
  assert.deepStrictEqual(clone(out.stats.hints), { p1_1: 2, p1_2: 0, p2_1: 3 });
  const l2 = fresh(); l2.stats.endedAt = 5000;
  const r2 = fresh(); r2.stats.endedAt = 6000;
  r2.phase = 'ended';
  const out2 = h.hooks.mergeState(l2, r2, { seat: 0, isHost: true });
  assert.strictEqual(out2.stats.endedAt, 6000);
});

test('room：roomSeq 大者胜；相等时取房主侧', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = fresh(); a.room = 'r2'; a.roomSeq = 2;
  const b = fresh(); b.room = 'r1'; b.roomSeq = 1;
  assert.strictEqual(h.hooks.mergeState(a, b, { seat: 0, isHost: true }).room, 'r2');
  assert.strictEqual(h.hooks.mergeState(b, a, { seat: 1, isHost: false }).room, 'r2');

  const c = fresh(); c.room = 'r2'; c.roomSeq = 1;
  const d = fresh(); d.room = 'r1'; d.roomSeq = 1;
  assert.strictEqual(h.hooks.mergeState(c, d, { seat: 0, isHost: true }).room, 'r2');
  assert.strictEqual(h.hooks.mergeState(c, d, { seat: 1, isHost: false }).room, 'r1');
});

test('solo：soloSeq 大者胜；相等时保留有 solo 的一侧；都有则房主优先', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = fresh(); a.soloSeq = 0; a.solo = null;
  const b = fresh(); b.soloSeq = 1; b.solo = { scene: 'r3_passage', by: 's1' };
  assert.deepStrictEqual(h.hooks.mergeState(a, b, { seat: 0, isHost: true }).solo, { scene: 'r3_passage', by: 's1' });
  assert.deepStrictEqual(h.hooks.mergeState(b, a, { seat: 1, isHost: false }).solo, { scene: 'r3_passage', by: 's1' });

  const c = fresh(); c.solo = { scene: 'r3_passage', by: 's0' };
  const d = fresh(); d.solo = { scene: 'r3_passage', by: 's1' };
  assert.deepStrictEqual(h.hooks.mergeState(c, d, { seat: 0, isHost: true }).solo, { scene: 'r3_passage', by: 's0' });
  assert.deepStrictEqual(h.hooks.mergeState(c, d, { seat: 1, isHost: false }).solo, { scene: 'r3_passage', by: 's1' });

  const e = fresh(); e.soloSeq = 2; e.solo = null;
  const f = fresh(); f.soloSeq = 1; f.solo = { scene: 'r3_passage', by: 's1' };
  assert.strictEqual(h.hooks.mergeState(e, f, { seat: 0, isHost: true }).solo, null);
  assert.strictEqual(h.hooks.mergeState(e, f, { seat: 0, isHost: true }).soloSeq, 2);
});

test('vote：同目标合并票；不同目标取较新；不同房间的 vote 丢弃', function () {
  const three = [{ seatIndex: 0, name: '甲' }, { seatIndex: 1, name: '乙' }, { seatIndex: 2, name: '丙' }];
  const h = createHarness({ seats: three });
  const base = r1Unlocked();
  const a = clone(base); a.vote = { to: 'r2', at: 10, votes: { s0: true } };
  const b = clone(base); b.vote = { to: 'r2', at: 20, votes: { s1: true } };
  const out = h.hooks.mergeState(a, b, { seat: 0, isHost: true });
  assert.deepStrictEqual(Object.keys(out.vote.votes).sort(), ['s0', 's1']);
  assert.strictEqual(out.vote.at, 10);
  assert.strictEqual(out.vote.to, 'r2');
  assert.strictEqual(out.room, 'r1', '尚缺一人同意，不应进房');

  const c = clone(base); c.vote = { to: 'r2', at: 10, votes: { s0: true } };
  const d = clone(base); d.vote = { to: 'r9', at: 99, votes: { s1: true } };
  const out2 = h.hooks.mergeState(c, d, { seat: 0, isHost: true });
  assert.strictEqual(out2.room, 'r1');
  assert.strictEqual(out2.vote, null, '较新但对不上出口的 vote 应被清空');

  const e = clone(base); e.room = 'r2'; e.roomSeq = 1; e.vote = { to: 'r3', at: 5, votes: { s0: true } };
  const f = clone(base); f.vote = { to: 'r2', at: 6, votes: { s1: true } };
  const out3 = h.hooks.mergeState(e, f, { seat: 0, isHost: true });
  assert.strictEqual(out3.room, 'r2');
  assert.strictEqual(out3.vote, null);
});

test('ended 优先并保留结果；双方 ended 时取房主结果', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = fresh(); local.phase = 'ended'; local.result = { score: 900, grade: 'A' };
  const remote = fresh();
  const out = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.strictEqual(out.phase, 'ended');
  assert.deepStrictEqual(out.result, { score: 900, grade: 'A' });

  const local2 = fresh(); local2.phase = 'ended'; local2.result = { score: 700, grade: 'B' };
  const remote2 = fresh(); remote2.phase = 'ended'; remote2.result = { score: 950, grade: 'S' };
  assert.strictEqual(h.hooks.mergeState(local2, remote2, { seat: 0, isHost: true }).result.score, 700);
  assert.strictEqual(h.hooks.mergeState(local2, remote2, { seat: 1, isHost: false }).result.score, 950);
});

test('mergeState 保留较高 rev/_ts/_pushId 元数据', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = fresh(); local.rev = 3; local._ts = 300; local._pushId = 'L';
  const remote = fresh(); remote.rev = 5; remote._ts = 500; remote._pushId = 'R';
  const out = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.strictEqual(out.rev, 5);
  assert.strictEqual(out._pushId, 'R');
});

/* ================================================================ */
section('C. 全员同意进房（vote → finalize）');

test('仅一人同意时留在原房间', function () {
  const h = createHarness({ seats: twoSeats() });
  const s = r1Unlocked();
  s.vote = { to: 'r2', at: Date.now(), votes: { s0: true } };
  const out = h.hooks.mergeState(s, fresh(), { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r1');
  assert.ok(out.vote && out.vote.votes.s0);
});

test('全员同意后自动执行 enterRoom，清空 vote 并递增 roomSeq', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = r1Unlocked(); a.vote = { to: 'r2', at: 10, votes: { s0: true } };
  const b = r1Unlocked(); b.vote = { to: 'r2', at: 20, votes: { s1: true } };
  const out = h.hooks.mergeState(a, b, { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r2');
  assert.strictEqual(out.vote, null);
  assert.strictEqual(out.roomSeq, 1);
  assert.strictEqual(out.flags.visited_r2, true);
});

test('全员同意但门未解锁：vote 清空，不换房', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = fresh(); a.vote = { to: 'r2', at: 10, votes: { s0: true } };
  const b = fresh(); b.vote = { to: 'r2', at: 20, votes: { s1: true } };
  const out = h.hooks.mergeState(a, b, { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r1');
  assert.strictEqual(out.vote, null);
});

test('vote 目标与当前房间出口不匹配时清空', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = r1Unlocked(); a.vote = { to: 'r3', at: 10, votes: { s0: true } };
  const out = h.hooks.mergeState(a, fresh(), { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r1');
  assert.strictEqual(out.vote, null);
});

test('solo 中存在玩家时不会因投票进房', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = r1Unlocked(); a.soloSeq = 1; a.solo = { scene: 'r3_passage', by: 's1' };
  a.vote = { to: 'r2', at: 10, votes: { s0: true, s1: true } };
  const out = h.hooks.mergeState(a, fresh(), { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r1');
  assert.ok(out.vote, 'solo 占用时保留 vote，待其返回后再收敛');
});

test('已离席者的 solo 在合并时被清除且 soloSeq 递增', function () {
  const h = createHarness({ seats: [{ seatIndex: 0, name: '甲' }] });
  const a = fresh(); a.soloSeq = 1; a.solo = { scene: 'r3_passage', by: 's1' };
  const out = h.hooks.mergeState(a, fresh(), { seat: 0, isHost: true });
  assert.strictEqual(out.solo, null);
  assert.strictEqual(out.soloSeq, 2);
});

test('全员同意返回上一间：r2 → r1，清空 vote，提示返回上一处', function () {
  const h = createHarness({ seats: twoSeats() });
  let a = r1Unlocked();
  a = must(a, { type: 'enterRoom', room: 'r2', viaExit: true });
  a.roomSeq = 2;
  a.vote = { to: 'r1', at: 10, votes: { s0: true } };
  const b = clone(a);
  b.vote = { to: 'r1', at: 20, votes: { s0: true, s1: true } };
  const out = h.hooks.mergeState(a, b, { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r1');
  assert.strictEqual(out.vote, null);
  assert.strictEqual(out.roomSeq, 3);
});

test('返回投票目标不是当前房间出口时清空', function () {
  const h = createHarness({ seats: twoSeats() });
  let a = r1Unlocked();
  a = must(a, { type: 'enterRoom', room: 'r2', viaExit: true });
  a.vote = { to: 'r4', at: 10, votes: { s0: true } };
  const out = h.hooks.mergeState(a, fresh(), { seat: 0, isHost: true });
  assert.strictEqual(out.room, 'r2');
  assert.strictEqual(out.vote, null);
  const r5 = fresh(); r5.room = 'r5'; r5.vote = { to: 'r1', at: 10, votes: { s0: true } };
  const out2 = h.hooks.mergeState(r5, clone(r5), { seat: 0, isHost: true });
  assert.strictEqual(out2.vote, null);
});

test('decorateExit / handleExitClick：返回出口显示“同意返回”，首票提示已同意返回', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  let st = r1Unlocked();
  st = must(st, { type: 'enterRoom', room: 'r2', viaExit: true });
  startPlaying(h, st, { seat: 1, host: false, seats: twoSeats() });
  const bk = chapter.rooms.r2.back;
  assert.ok(bk && bk.back === true, 'r2 应有 back 出口');
  const cur = { scene: 'r2', inZone: true, unlocked: true, to: 'r1', label: bk.label, lockedText: '', ex: bk };
  const none = h.App.online.decorateExit({ visible: true, enabled: true, label: bk.label, hint: '' }, cur);
  assert.strictEqual(none.label, '同意返回（0/2）');
  assert.ok(/返回上一处/.test(none.hint));
  h.App.online.handleExitClick(cur);
  await tick();
  st = h.App.getState();
  assert.strictEqual(st.room, 'r2');
  assert.strictEqual(st.vote.to, 'r1');
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '已同意返回，等待队友到门口同意。');
  const voted = h.App.online.decorateExit({ visible: true, enabled: true, label: bk.label, hint: '' }, cur);
  assert.strictEqual(voted.label, '已同意 · 等待队友（1/2）');
  // 队友同意后合并 → 回到 r1 并提示“返回上一处”
  const remote = clone(st);
  remote.vote = { to: 'r1', at: st.vote.at + 1, votes: { s0: true, s1: true } };
  const merged = h.hooks.mergeState(st, remote, { seat: 1, isHost: false });
  assert.strictEqual(merged.room, 'r1');
  h.logs.events.length = 0;
  h.hooks.onState(merged, { status: 'playing' });
  await tick();
  assert.strictEqual(h.App.getState().room, 'r1');
  assert.ok(h.logs.events.some(function (e) {
    return (e.events || []).some(function (ev) { return ev.type === 'toast' && ev.text === '全员同意，返回上一处。'; });
  }), '返回上一间应有返回提示');
});

/* ================================================================ */
section('D. drift / own mismatch');

test('checkHostDrift 检测房主权威字段被覆盖', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = fresh();
  const remote = fresh();
  assert.strictEqual(h.hooks.checkHostDrift(local, remote), false);

  const sSolved = fresh(); sSolved.solved.p1_1 = true;
  assert.strictEqual(h.hooks.checkHostDrift(sSolved, remote), true);

  const sFlag = fresh(); sFlag.flags.r1_door_open = true;
  assert.strictEqual(h.hooks.checkHostDrift(sFlag, remote), true);

  const sRoom = fresh(); sRoom.roomSeq = 2;
  assert.strictEqual(h.hooks.checkHostDrift(sRoom, remote), true);

  const sSolo = fresh(); sSolo.soloSeq = 2;
  assert.strictEqual(h.hooks.checkHostDrift(sSolo, remote), true);

  const sEnd = fresh(); sEnd.phase = 'ended';
  assert.strictEqual(h.hooks.checkHostDrift(sEnd, remote), true);

  const lv = fresh(); lv.vote = { to: 'r2', at: 1, votes: { s0: true } };
  const rv = fresh(); rv.vote = { to: 'r2', at: 1, votes: {} };
  assert.strictEqual(h.hooks.checkHostDrift(lv, rv), true);
});

test('checkOwnMismatch 与 drift 同口径', function () {
  const h = createHarness({ seats: twoSeats() });
  const merged = fresh(); merged.vote = { to: 'r2', at: 1, votes: { s1: true } };
  const remote = fresh(); remote.vote = { to: 'r2', at: 1, votes: {} };
  assert.strictEqual(h.hooks.checkOwnMismatch(merged, remote), true);
  assert.strictEqual(h.hooks.checkOwnMismatch(fresh(), fresh()), false);
});

/* ================================================================ */
section('E. 本地动作、出口同意与远端合并');

test('尚未开局时 dispatchLocal 返回失败', function () {
  const h = createHarness();
  const r = h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_matches' });
  assert.strictEqual(r.ok, false);
});

test('onState 忽略 waiting 状态与无 phase 状态', function () {
  const h = createHarness();
  h.hooks.onState(fresh(), { status: 'waiting' });
  assert.strictEqual(h.App.online.active(), false);
  h.hooks.onState({ schema: 1 }, { status: 'playing' });
  assert.strictEqual(h.App.getState(), null);
});

test('开局：onState 触发 startWithState 并设定座位 actor', function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  assert.strictEqual(h.App.online.active(), true);
  assert.strictEqual(h.App.getState().room, 'r1');
  assert.strictEqual(h.logs.startWithState.length, 1);
  assert.strictEqual(h.logs.startWithState[0].actor, 's1');
  assert.strictEqual(h.ESOnline.getActor(), 's1');
});

test('本地互动（拾取洋火）以本人 actor 归约并推送远端', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  const res = h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_matches', actor: 's0' });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(h.App.getState().taken.o_r1_matches, true);
  assert.ok(h.App.getState().inventory.indexOf('yanghuo') >= 0);
  await tick();
  const last = h.logs.pushes[h.logs.pushes.length - 1];
  assert.ok(last && last.taken.o_r1_matches, '应推送含拾取结果的状态');
  assert.ok((last.rev || 0) >= 0);
});

test('远端合并：队友解谜结果并入本地并保留本人物品', function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  let s = fresh();
  s = must(s, { type: 'interact', id: 'o_r1_matches' });
  startPlaying(h, s, { seat: 1, host: false, seats: twoSeats() });
  // 本地再点亮红烛；远端（房主）先解了 p1_2
  const localRes = h.App.online.dispatchLocal({ type: 'useItem', item: 'yanghuo', target: 'o_r1_candle' });
  assert.strictEqual(localRes.ok, true);
  const remote = clone(h.App.getState());
  remote.solved.p1_2 = true;
  remote.flags.r1_box_open = true;
  remote.inventory = ['xitie', 'yanghuo', 'tongyaoshi', 'hunyue_shang'];
  remote.taken.o_r1_box = true;
  const merged = h.hooks.mergeState(h.App.getState(), remote, { seat: 1, isHost: false });
  h.hooks.onState(merged, { status: 'playing' });
  const cur = h.App.getState();
  assert.strictEqual(cur.solved.p1_1, true);
  assert.strictEqual(cur.solved.p1_2, true);
  assert.ok(cur.inventory.indexOf('yanghuo') >= 0);
  assert.ok(cur.inventory.indexOf('tongyaoshi') >= 0);
});

test('decorateExit：未解锁 / 同意人数 / 已同意 / 夹道占用 / soloReturn', function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  const ex = chapter.rooms.r1.exit;

  const locked = h.App.online.decorateExit({ visible: true, enabled: false, label: '前往东厢', hint: '' },
    { scene: 'r1', inZone: true, unlocked: false, to: 'r2', label: '前往东厢', lockedText: ex.lockedText, ex: ex });
  assert.strictEqual(locked.label, '前往东厢');
  assert.strictEqual(locked.hint, '');

  const cur = { scene: 'r1', inZone: true, unlocked: true, to: 'r2', label: '前往东厢', lockedText: ex.lockedText, ex: ex };
  const none = h.App.online.decorateExit({ visible: true, enabled: true, label: '前往东厢', hint: '' }, cur);
  assert.strictEqual(none.enabled, true);
  assert.strictEqual(none.label, '同意前往（0/2）');
  assert.ok(/全员到齐/.test(none.hint));

  h.App.state = r1Unlocked();
  h.App.state.vote = { to: 'r2', at: 1, votes: { s1: true } };
  const voted = h.App.online.decorateExit({ visible: true, enabled: true, label: '前往东厢', hint: '' }, cur);
  assert.strictEqual(voted.label, '已同意 · 等待队友（1/2）');
  assert.strictEqual(voted.hint, '已同意，等待其他队友到门口同意。');

  h.App.state = r1Unlocked();
  h.App.state.solo = { scene: 'r3_passage', by: 's0' };
  const waiting = h.App.online.decorateExit({ visible: true, enabled: true, label: '前往祠堂', hint: '' },
    { scene: 'r3', inZone: true, unlocked: true, to: 'r4', label: '前往祠堂', lockedText: '', ex: chapter.rooms.r3.exit });
  assert.strictEqual(waiting.enabled, false);
  assert.strictEqual(waiting.hint, '等待 甲 从夹道返回…');

  const back = h.App.online.decorateExit({ visible: true, enabled: true, label: '离开夹道', hint: '' },
    { scene: 'r3_passage', inZone: true, unlocked: true, to: 'r3', label: '离开夹道', lockedText: '', ex: chapter.rooms.r3_passage.exit });
  assert.strictEqual(back.label, '离开夹道');
  assert.strictEqual(back.hint, '');
});

test('handleExitClick：未解锁/不在区域/夹道占用/已投/离开夹道', function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, r1Unlocked(), { seat: 1, host: false, seats: twoSeats() });
  const ex = chapter.rooms.r1.exit;

  h.App.online.handleExitClick({ scene: 'r1', inZone: false, unlocked: true, to: 'r2', ex: ex });
  assert.strictEqual(h.App.getState().vote, undefined);

  const before = h.logs.toasts.length;
  h.App.online.handleExitClick({ scene: 'r1', inZone: true, unlocked: false, to: 'r2', label: '前往东厢', lockedText: ex.lockedText, ex: ex });
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], ex.lockedText);
  assert.ok(h.logs.toasts.length > before);

  h.App.state.solo = { scene: 'r3_passage', by: 's0' };
  h.App.online.handleExitClick({ scene: 'r1', inZone: true, unlocked: true, to: 'r2', ex: ex });
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '等待 甲 从夹道返回。');
  h.App.state.solo = null;

  h.App.online.handleExitClick({ scene: 'r3_passage', inZone: true, unlocked: true, to: 'r3', ex: chapter.rooms.r3_passage.exit });
  assert.strictEqual(h.logs.doExit, 1, 'soloReturn 应走本地 doExit');

  h.App.state.vote = { to: 'r2', at: 1, votes: { s1: true } };
  const n = h.logs.pushes.length;
  h.App.online.handleExitClick({ scene: 'r1', inZone: true, unlocked: true, to: 'r2', ex: ex });
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '已同意，等待其他队友到门口同意。');
  assert.strictEqual(h.logs.pushes.length, n);
});

test('同意前往：首票记为等待，队友同意后两端合并自动进入 R2', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, r1Unlocked(), { seat: 1, host: false, seats: twoSeats() });
  const cur = { scene: 'r1', inZone: true, unlocked: true, to: 'r2', label: '前往东厢', lockedText: '', ex: chapter.rooms.r1.exit };

  h.App.online.handleExitClick(cur);
  await tick();
  let st = h.App.getState();
  assert.strictEqual(st.room, 'r1');
  assert.deepStrictEqual(st.vote, { to: 'r2', at: st.vote.at, votes: { s1: true } });
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '已同意前往，等待队友到门口同意。');
  assert.ok(h.logs.pushes.length >= 1, '应推送投票状态');

  // 另一名玩家同意：模拟 SDK 合并后回调 onState
  const remote = r1Unlocked();
  remote.vote = { to: 'r2', at: Date.now(), votes: { s0: true } };
  const merged = h.hooks.mergeState(h.App.getState(), remote, { seat: 1, isHost: false });
  assert.strictEqual(merged.room, 'r2');
  h.hooks.onState(merged, { status: 'playing' });
  await tick();
  st = h.App.getState();
  assert.strictEqual(st.room, 'r2');
  assert.strictEqual(st.vote, null);
  assert.strictEqual(st.roomSeq, 1);
  assert.ok(h.logs.events.some(function (e) {
    return (e.events || []).some(function (ev) { return ev.type === 'toast' && ev.text === '全员同意，前往下一处。'; });
  }), '进入新房间应有全员同意提示');
});

test('voteExit action 走投票而不是直接换房', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  startPlaying(h, r1Unlocked(), { seat: 0, host: true, seats: twoSeats() });
  const r = h.App.online.dispatchLocal({ type: 'voteExit', to: 'r2' });
  assert.strictEqual(r.ok, true);
  await tick();
  assert.strictEqual(h.App.getState().room, 'r1');
  assert.deepStrictEqual(Object.keys(h.App.getState().vote.votes), ['s0']);
});

/* ================================================================ */
section('F. 单人夹道占位与离席');

test('进入夹道：solo 归本人，soloSeq 递增并推送', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, r3ForPassage(), { seat: 1, host: false, seats: twoSeats() });
  assert.strictEqual(h.App.getState().room, 'r3');
  const res = h.App.online.dispatchLocal({ type: 'interact', id: 'o_r3_passage' });
  assert.strictEqual(res.ok, true);
  const st = h.App.getState();
  assert.deepStrictEqual(st.solo, { scene: 'r3_passage', by: 's1' });
  assert.strictEqual(st.soloSeq, 1);
  await tick();
  const last = h.logs.pushes[h.logs.pushes.length - 1];
  assert.deepStrictEqual(last.solo, { scene: 'r3_passage', by: 's1' });

  const other = h.hooks.mergeState(fresh(), st, { seat: 0, isHost: true });
  assert.deepStrictEqual(other.solo, { scene: 'r3_passage', by: 's1' });
});

test('夹道内完成撬匣并离开：solo 清空、soloSeq 递增', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, r3ForPassage(), { seat: 1, host: false, seats: twoSeats() });
  h.App.online.dispatchLocal({ type: 'interact', id: 'o_r3_passage' });
  const useRes = h.App.online.dispatchLocal({ type: 'useItem', item: 'yinzai', target: 'o_r3p_box' });
  assert.strictEqual(useRes.ok, true);
  assert.strictEqual(h.App.getState().solved.p3_3, true);
  assert.ok(h.App.getState().inventory.indexOf('changmingsuo') >= 0);
  const leaveRes = h.App.online.dispatchLocal({ type: 'leaveSolo' });
  assert.strictEqual(leaveRes.ok, true);
  assert.strictEqual(h.App.getState().solo, null);
  assert.strictEqual(h.App.getState().soloSeq, 2);
  await tick();
});

test('onSeatLeft：房主收敛离席者的 solo 并补推；提示离席', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  const s = r3ForPassage();
  s.solo = { scene: 'r3_passage', by: 's1' };
  s.soloSeq = 1;
  startPlaying(h, s, { seat: 0, host: true, seats: twoSeats() });
  h.sync.seats = [{ seatIndex: 0, name: '甲' }];
  h.hooks.onSeatLeft({ seatIndex: 1, name: '乙' });
  await tick();
  const st = h.App.getState();
  assert.strictEqual(st.solo, null);
  assert.strictEqual(st.soloSeq, 2);
  const last = h.logs.pushes[h.logs.pushes.length - 1];
  assert.strictEqual(last.solo, null);
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '乙 离开了房间。');
});

test('onSeatLeft：成员仅提示并刷新座位，不改状态', function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  h.sync.seats = [{ seatIndex: 0, name: '甲' }, { seatIndex: 1, name: '乙' }];
  const before = clone(h.App.getState());
  h.hooks.onSeatLeft({ seatIndex: 0, name: '甲' });
  assert.deepStrictEqual(h.App.getState(), before);
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '甲 离开了房间。');
});

/* ================================================================ */
section('G. 结局、关闭与清理');

test('结局：onState 收到 ended 状态时入队过场与结算，且不重复', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  startPlaying(h, r3ForPassage(), { seat: 0, host: true, seats: twoSeats() });
  const ended = clone(h.App.getState());
  ended.phase = 'ended';
  ended.result = { score: 910, grade: 'S', elapsedMs: 1000 };
  h.hooks.onState(ended, { status: 'finished' });
  await tick();
  const evs = h.logs.events[h.logs.events.length - 1].events;
  assert.ok(evs.some(function (e) { return e.type === 'cutscene' && e.id === 'ending'; }), '应入队结局过场');
  const endEv = evs.filter(function (e) { return e.type === 'ending'; })[0];
  assert.ok(endEv && endEv.result && endEv.result.score === 910);
  assert.deepStrictEqual(h.logs.onlineEnd, ['win']);

  const count = h.logs.events.length;
  h.hooks.onState(ended, { status: 'finished' });
  assert.strictEqual(h.logs.events.length, count, '重复 ended 状态不应再次触发结算事件');
});

test('结束后 dispatchLocal 被拒绝并提示', function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  startPlaying(h, r3ForPassage(), { seat: 0, host: true, seats: twoSeats() });
  const ended = clone(h.App.getState());
  ended.phase = 'ended';
  ended.result = { score: 900, grade: 'A' };
  h.hooks.onState(ended, { status: 'finished' });
  const r = h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_matches' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '已经结束了。');
});

test('onClosed：重置对局、回落地页并提示原因', function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  h.hooks.onClosed('host-left');
  assert.strictEqual(h.App.online.active(), false);
  assert.strictEqual(h.logs.toLanding, 1);
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '房主已离开，房间已关闭。');

  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  h.hooks.onClosed('closed');
  assert.strictEqual(h.logs.toasts[h.logs.toasts.length - 1], '房间已关闭。');

  const n = h.logs.toasts.length;
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  h.hooks.onClosed('left');
  assert.strictEqual(h.logs.toasts.length, n, '主动离开不再弹关闭提示');
});

test('onBeforeLeave：房主在 playing 离席时埋点结束', function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  h.hooks.onBeforeLeave({ wasHost: true, status: 'playing' });
  assert.deepStrictEqual(h.logs.onlineEnd, ['left']);
});

/* ================================================================ */
section('H. 创建/加入房间');

test('createRoom：校验昵称、写入等待态并 enterRoom', async function () {
  const h = createHarness();
  let err = null;
  await h.ESOnline.createRoom({ name: '   ' }).catch(function (e) { err = e; });
  assert.ok(err && /昵称/.test(err.message));

  const res = await h.ESOnline.createRoom({ name: '  甲  ' });
  assert.deepStrictEqual(clone(res), { code: '4321', seat: 0 });
  assert.ok(h.logs.createRoom);
  assert.strictEqual(h.logs.createRoom.name, '甲');
  assert.strictEqual(h.logs.createRoom.status, 'waiting');
  const st = h.logs.createRoom.state;
  assert.strictEqual(st.waiting, true);
  assert.strictEqual(st.seat, 0);
  assert.strictEqual(st.rev, 1);
  assert.strictEqual(st.chapterId, 'paper-bride');
  assert.ok(!st.phase);
  assert.strictEqual(h.logs.enterRoom.length, 1);
  const er = h.logs.enterRoom[0];
  assert.strictEqual(er.code, '4321');
  assert.strictEqual(er.seat, 0);
  assert.strictEqual(er.isHost, true);
  assert.strictEqual(er.status, 'waiting');
  assert.strictEqual(er.initial, 'waiting');
});

test('joinRoom：校验房间号，等待中房间以 waiting 进入', async function () {
  const h = createHarness({ search: '?room=7788' });
  let err = null;
  await h.ESOnline.joinRoom({ code: '12', name: '乙' }).catch(function (e) { err = e; });
  assert.ok(err && /4 位/.test(err.message));

  const res = await h.ESOnline.joinRoom({ code: '4321', name: '乙' });
  assert.deepStrictEqual(clone(res), { seat: 1 });
  const er = h.logs.enterRoom[0];
  assert.strictEqual(er.seat, 1);
  assert.strictEqual(er.isHost, false);
  assert.strictEqual(er.status, 'waiting');
  assert.strictEqual(er.initial, 'waiting');
});

test('joinRoom：对局中的房间以 apply 进入', async function () {
  const h = createHarness({
    joinResult: {
      seatIndex: 2,
      room: { status: 'playing', seats: [{ seatIndex: 0, name: '甲' }, { seatIndex: 2, name: '丙' }], state: fresh() }
    }
  });
  await h.ESOnline.joinRoom({ code: '4321', name: '丙' });
  const er = h.logs.enterRoom[0];
  assert.strictEqual(er.seat, 2);
  assert.strictEqual(er.status, 'playing');
  assert.strictEqual(er.initial, 'apply');
});

test('joinRoom：已结束房间无 state 时以 none 进入', async function () {
  const h = createHarness({
    joinResult: { seatIndex: 1, room: { status: 'finished', seats: [{ seatIndex: 0, name: '甲' }, { seatIndex: 1, name: '乙' }] } }
  });
  await h.ESOnline.joinRoom({ code: '4321', name: '乙' });
  assert.strictEqual(h.logs.enterRoom[0].status, 'finished');
  assert.strictEqual(h.logs.enterRoom[0].initial, 'none');
});

test('落地页 ?room=7788 预填房间号', function () {
  const h = createHarness({ search: '?room=7788' });
  assert.ok(h.sandbox.ESOnline && h.sandbox.location.search === '?room=7788');
});

/* ================================================================ */
section('I. 共享观战弹窗与结果优先');

function pzState(opts) {
  opts = opts || {};
  const s = fresh();
  s.flags.r1_candle_lit = true;
  s.puzzle = {
    id: opts.id || 'p1_2',
    by: opts.by || 's0',
    at: opts.at == null ? 100 : opts.at,
    sid: opts.sid || ((opts.by || 's0') + '@' + (opts.at == null ? 100 : opts.at) + '@' + (opts.seq || 1)),
    room: opts.room || 'r1',
    draft: opts.draft === undefined ? null : opts.draft
  };
  s.puzzleSeq = opts.seq == null ? 1 : opts.seq;
  return s;
}

test('mergeState：puzzle 按 puzzleSeq LWW，草稿较新覆盖旧草稿', function () {
  const h = createHarness({ seats: twoSeats() });
  const draftNew = { t: 'code', input: '10' };
  const local = pzState({ sid: 's0@100@1', seq: 2, draft: { t: 'code', input: '1' } });
  const remote = pzState({ sid: 's0@100@1', seq: 3, draft: draftNew });
  const out1 = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.deepStrictEqual(out1.puzzle.draft, draftNew);
  assert.strictEqual(out1.puzzleSeq, 3);
  const out2 = h.hooks.mergeState(remote, local, { seat: 1, isHost: false });
  assert.deepStrictEqual(out2.puzzle.draft, draftNew, '低序号旧草稿不应覆盖新草稿');
  assert.strictEqual(out2.puzzleSeq, 3);
});

test('mergeState：旧草稿遇到远端已解时被最终清理，不复活会话', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = pzState({ sid: 's0@100@5', seq: 5, draft: { t: 'code', input: '102' } });
  const remote = fresh();
  remote.flags.r1_candle_lit = true;
  remote.flags.r1_box_open = true;
  remote.solved.p1_2 = true;
  remote.inventory = ['tongyaoshi', 'hunyue_shang'];
  remote.puzzleSeq = 4;
  const out = h.hooks.mergeState(local, remote, { seat: 1, isHost: false });
  assert.strictEqual(out.solved.p1_2, true);
  assert.strictEqual(out.puzzle, null, '已解谜题不应再保留观战会话');
  assert.strictEqual(out.puzzleSeq, 6, '清理会话需递增 puzzleSeq');
});

test('mergeState：同 seq 并发会话确定性收敛（较早 at 优先，其次 sid 字典序）', function () {
  const h = createHarness({ seats: twoSeats() });
  const a = pzState({ by: 's0', at: 200, sid: 's0@200@1', seq: 1 });
  const b = pzState({ by: 's1', at: 100, sid: 's1@100@1', seq: 1 });
  const o1 = h.hooks.mergeState(a, b, { seat: 0, isHost: true });
  const o2 = h.hooks.mergeState(b, a, { seat: 1, isHost: false });
  assert.strictEqual(o1.puzzle.by, 's1');
  assert.strictEqual(o2.puzzle.by, 's1');
  assert.strictEqual(o1.puzzleSeq, 1);

  const c = pzState({ by: 's0', at: 100, sid: 's0@100@1', seq: 1 });
  const d = pzState({ by: 's1', at: 100, sid: 's1@100@1', seq: 1 });
  assert.strictEqual(h.hooks.mergeState(c, d, { seat: 0, isHost: true }).puzzle.by, 's0');
  assert.strictEqual(h.hooks.mergeState(d, c, { seat: 1, isHost: false }).puzzle.by, 's0');
});

test('mergeState：同 seq 且同 sid 时房主侧草稿优先', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = pzState({ sid: 's0@100@1', seq: 1, draft: { t: 'code', input: '12' } });
  const remote = pzState({ sid: 's0@100@1', seq: 1, draft: { t: 'code', input: '1' } });
  const hostOut = h.hooks.mergeState(local, remote, { seat: 0, isHost: true });
  assert.strictEqual(hostOut.puzzle.draft.input, '12');
  const guestOut = h.hooks.mergeState(local, remote, { seat: 1, isHost: false });
  assert.strictEqual(guestOut.puzzle.draft.input, '1');
});

test('finalize：发起人离席/换房/已解/结束时自动清理会话并递增 puzzleSeq', function () {
  const onlyOne = createHarness({ seats: [{ seatIndex: 0, name: '甲' }] });
  const left = onlyOne.hooks.mergeState(pzState({ by: 's1', seq: 2 }), fresh(), { seat: 0, isHost: true });
  assert.strictEqual(left.puzzle, null, '发起人离席后应清理会话');
  assert.strictEqual(left.puzzleSeq, 3);

  const h = createHarness({ seats: twoSeats() });
  const moved = pzState({ by: 's0', seq: 2, room: 'r1' });
  moved.room = 'r2'; moved.roomSeq = 1;
  const movedOut = h.hooks.mergeState(moved, clone(moved), { seat: 0, isHost: true });
  assert.strictEqual(movedOut.puzzle, null, '发起人换房后应清理会话');

  const ended = pzState({ by: 's0', seq: 2 });
  ended.phase = 'ended';
  const endedOut = h.hooks.mergeState(ended, clone(ended), { seat: 0, isHost: true });
  assert.strictEqual(endedOut.puzzle, null, '结束时不应保留观战会话');
});

test('checkHostDrift：本地 puzzleSeq 更高时要求补推', function () {
  const h = createHarness({ seats: twoSeats() });
  const local = pzState({ seq: 3, draft: { t: 'code', input: '102' } });
  const remote = pzState({ seq: 1 });
  assert.strictEqual(h.hooks.checkHostDrift(local, remote), true);
  assert.strictEqual(h.hooks.checkHostDrift(remote, local), false);
});

test('interact 打开机关：本地开启观战会话并推送', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  const s = fresh(); s.flags.r1_candle_lit = true;
  startPlaying(h, s, { seat: 0, host: true, seats: twoSeats() });
  const res = h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_box' });
  await tick();
  assert.strictEqual(res.ok, true);
  const st = h.App.getState();
  assert.ok(st.puzzle, '应写入 puzzle 会话');
  assert.strictEqual(st.puzzle.id, 'p1_2');
  assert.strictEqual(st.puzzle.by, 's0');
  assert.strictEqual(st.puzzle.room, 'r1');
  assert.strictEqual(st.puzzle.draft, null);
  assert.strictEqual(st.puzzleSeq, 1);
  assert.ok(/^s0@\d+@1$/.test(st.puzzle.sid));
  assert.ok(h.logs.events.some(function (e) {
    return e.events.some(function (ev) { return ev.type === 'openPuzzle' && ev.puzzleId === 'p1_2'; });
  }));
  const last = h.logs.pushes[h.logs.pushes.length - 1];
  assert.ok(last.puzzle && last.puzzle.by === 's0');
});

test('puzzleDraft：草稿合并节流推送，无效谜题忽略', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  const s = fresh(); s.flags.r1_candle_lit = true;
  startPlaying(h, s, { seat: 0, host: true, seats: twoSeats() });
  h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_box' });
  await tick();
  const n = h.logs.pushes.length;
  const seq0 = h.App.getState().puzzleSeq;

  h.App.online.puzzleDraft('p9_x', { t: 'code', input: '9' });
  assert.strictEqual(h.App.getState().puzzleSeq, seq0, '非当前会话的草稿应忽略');

  h.App.online.puzzleDraft('p1_2', { t: 'code', input: '1' });
  h.App.online.puzzleDraft('p1_2', { t: 'code', input: '10' });
  h.App.online.puzzleDraft('p1_2', { t: 'code', input: '102' });
  const st = h.App.getState();
  assert.deepStrictEqual(st.puzzle.draft, { t: 'code', input: '102' });
  assert.strictEqual(st.puzzleSeq, seq0 + 3);
  assert.strictEqual(h.logs.pushes.length, n, '草稿不应同步立即推送');

  await new Promise(function (r) { setTimeout(r, 180); });
  assert.strictEqual(h.logs.pushes.length, n + 1, '节流窗口内多次草稿只推送一次');
  const pushed = h.logs.pushes[h.logs.pushes.length - 1];
  assert.deepStrictEqual(pushed.puzzle.draft, { t: 'code', input: '102' });
});

test('puzzleCancel：取消会话并推送；未触发的草稿定时器被丢弃', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  const s = fresh(); s.flags.r1_candle_lit = true;
  startPlaying(h, s, { seat: 0, host: true, seats: twoSeats() });
  h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_box' });
  await tick();
  const seq0 = h.App.getState().puzzleSeq;
  h.App.online.puzzleDraft('p1_2', { t: 'code', input: '10' });
  const n = h.logs.pushes.length;
  h.App.online.puzzleCancel('p1_2');
  await tick();
  const st = h.App.getState();
  assert.strictEqual(st.puzzle, null);
  assert.strictEqual(st.puzzleSeq, seq0 + 2);
  assert.strictEqual(h.logs.pushes.length, n + 1);
  assert.strictEqual(h.logs.pushes[h.logs.pushes.length - 1].puzzle, null);
  await new Promise(function (r) { setTimeout(r, 180); });
  assert.strictEqual(h.logs.pushes.length, n + 1, '取消后不应再推送残留草稿');
});

test('占用时本地再点同一机关：不覆盖会话，提示并强制打开观战', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  const st0 = pzState({ by: 's0', at: 100, sid: 's0@100@1', seq: 1, draft: { t: 'code', input: '1' } });
  startPlaying(h, st0, { seat: 1, host: false, seats: twoSeats() });
  const n = h.logs.pushes.length;
  const res = h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_box' });
  await tick();
  assert.strictEqual(res.ok, true);
  const st = h.App.getState();
  assert.strictEqual(st.puzzle.by, 's0', '他人正在解时不应抢夺会话');
  assert.strictEqual(st.puzzle.sid, 's0@100@1');
  assert.strictEqual(h.logs.pushes.length, n, '占用不应触发推送');
  const evs = res.events;
  assert.ok(evs[0] && evs[0].type === 'toast' && /甲/.test(evs[0].text) && /观战/.test(evs[0].text));
  assert.ok(evs.some(function (e) {
    return e.type === 'watchPuzzle' && e.force === true && e.session && e.session.by === 's0';
  }));
});

test('本地解开当前会话谜题：清理会话并推送 solved', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  const s = fresh(); s.flags.r1_candle_lit = true;
  startPlaying(h, s, { seat: 0, host: true, seats: twoSeats() });
  h.App.online.dispatchLocal({ type: 'interact', id: 'o_r1_box' });
  await tick();
  const seq0 = h.App.getState().puzzleSeq;
  const res = h.App.online.dispatchLocal({ type: 'solvePuzzle', puzzle: 'p1_2' });
  await tick();
  assert.strictEqual(res.ok, true);
  const st = h.App.getState();
  assert.strictEqual(st.solved.p1_2, true);
  assert.strictEqual(st.puzzle, null);
  assert.strictEqual(st.puzzleSeq, seq0 + 1);
  const last = h.logs.pushes[h.logs.pushes.length - 1];
  assert.strictEqual(last.solved.p1_2, true);
  assert.strictEqual(last.puzzle, null);
});

test('远端开启/更新/取消观战：onState 生成 watchPuzzle 与 watchClose', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });

  const s1 = pzState({ by: 's0', at: 100, sid: 's0@100@1', seq: 1, draft: { t: 'code', input: '1' } });
  h.hooks.onState(clone(s1), { status: 'playing' });
  await tick();
  let evs = h.logs.events[h.logs.events.length - 1].events;
  assert.ok(evs.some(function (e) { return e.type === 'watchPuzzle' && e.session.draft.input === '1'; }));
  assert.ok(!evs.some(function (e) { return e.type === 'watchClose'; }), '新会话不应关闭观战');

  const s2 = pzState({ by: 's0', at: 100, sid: 's0@100@1', seq: 2, draft: { t: 'code', input: '10' } });
  h.hooks.onState(clone(s2), { status: 'playing' });
  await tick();
  evs = h.logs.events[h.logs.events.length - 1].events;
  assert.ok(evs.some(function (e) { return e.type === 'watchPuzzle' && e.session.draft.input === '10'; }));
  assert.ok(!evs.some(function (e) { return e.type === 'watchClose'; }), '同一会话更新草稿不应关闭观战');

  const s3 = clone(s2); s3.puzzle = null; s3.puzzleSeq = 3;
  h.hooks.onState(clone(s3), { status: 'playing' });
  await tick();
  evs = h.logs.events[h.logs.events.length - 1].events;
  assert.ok(evs.some(function (e) { return e.type === 'watchClose' && e.key === 's0@100@1'; }));
  assert.ok(!evs.some(function (e) { return e.type === 'puzzleLost'; }), '非发起人不应收到 puzzleLost');
  assert.ok(!evs.some(function (e) { return e.type === 'watchPuzzle'; }), '取消后不应重开观战');
});

test('发起人会话被远端结果覆盖：watchClose + puzzleLost', async function () {
  const h = createHarness({ seat: 0, isHost: true, seats: twoSeats() });
  const s0 = pzState({ by: 's0', at: 100, sid: 's0@100@1', seq: 1 });
  startPlaying(h, s0, { seat: 0, host: true, seats: twoSeats() });
  const remote = clone(s0); remote.puzzle = null; remote.puzzleSeq = 2;
  h.hooks.onState(remote, { status: 'playing' });
  await tick();
  const evs = h.logs.events[h.logs.events.length - 1].events;
  const types = evs.map(function (e) { return e.type; });
  assert.ok(types.indexOf('watchClose') >= 0);
  assert.ok(types.indexOf('puzzleLost') >= 0, '发起人应关闭本地编辑器');
  assert.ok(evs.some(function (e) { return e.type === 'puzzleLost' && e.pid === 'p1_2'; }));
  assert.ok(types.indexOf('watchClose') < types.indexOf('puzzleLost'));
});

test('结果优先：观战者收到 solved 差集事件（关闭观战、提示、过场、道具、不重复）', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  const base = fresh(); base.flags.r1_candle_lit = true;
  const prev = pzState({ by: 's0', at: 100, sid: 's0@100@1', seq: 1, draft: { t: 'code', input: '102' } });
  startPlaying(h, prev, { seat: 1, host: false, seats: twoSeats() });

  const solved = must(clone(prev), { type: 'solvePuzzle', puzzle: 'p1_2' });
  solved.puzzle = null;
  solved.puzzleSeq = 2;
  solved.stats.endedAt = 0;
  h.hooks.onState(clone(solved), { status: 'playing' });
  await tick();
  const evs = h.logs.events[h.logs.events.length - 1].events;
  const types = evs.map(function (e) { return e.type; });
  assert.ok(types.indexOf('watchClose') >= 0, '结果到达应先关闭观战弹窗');
  assert.ok(types.indexOf('solved') < types.indexOf('gain'), '应先提示解开，再展示道具');
  assert.ok(evs.some(function (e) { return e.type === 'solved' && e.puzzleId === 'p1_2'; }));
  assert.ok(evs.some(function (e) { return e.type === 'toast' && /铜钥匙/.test(e.text); }), '应带出 onSolve 附带 toast');
  const gains = evs.filter(function (e) { return e.type === 'gain'; }).map(function (e) { return e.item; }).sort();
  assert.deepStrictEqual(gains, ['hunyue_shang', 'tongyaoshi']);
  assert.ok(!evs.some(function (e) { return e.type === 'watchPuzzle'; }), '已解谜题不应再打开观战');
  assert.strictEqual(h.App.getState().puzzle, null);
});

test('结果优先：远端解谜触发谜题过场；结局过场与 ending 不重复', async function () {
  const h = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h, fresh(), { seat: 1, host: false, seats: twoSeats() });
  const r2 = must(clone(fresh()), { type: 'solvePuzzle', puzzle: 'p2_1' });
  h.hooks.onState(clone(r2), { status: 'playing' });
  await tick();
  let evs = h.logs.events[h.logs.events.length - 1].events;
  assert.ok(evs.some(function (e) { return e.type === 'cutscene' && e.id === 'r2_mirror'; }), '应播放谜题过场');
  assert.ok(evs.some(function (e) { return e.type === 'gain' && e.item === 'yinjiandao'; }));
  assert.ok(evs.some(function (e) { return e.type === 'solved' && e.puzzleId === 'p2_1'; }));

  const h2 = createHarness({ seat: 1, isHost: false, seats: twoSeats() });
  startPlaying(h2, fresh(), { seat: 1, host: false, seats: twoSeats() });
  const endState = must(clone(fresh()), { type: 'solvePuzzle', puzzle: 'p5_3' });
  endState.result = { score: 888, grade: 'A' };
  h2.hooks.onState(clone(endState), { status: 'finished' });
  await tick();
  evs = h2.logs.events[h2.logs.events.length - 1].events;
  const endCuts = evs.filter(function (e) { return e.type === 'cutscene' && e.id === 'ending'; });
  assert.strictEqual(endCuts.length, 1, '结局过场只应播放一次');
  const endEvs = evs.filter(function (e) { return e.type === 'ending'; });
  assert.strictEqual(endEvs.length, 1);
  assert.strictEqual(endEvs[0].result.score, 888);
});

/* ================================================================ */
(async function run() {
  for (const t of tests) {
    if (t.section) { console.log('\n== ' + t.section + ' =='); continue; }
    try {
      await t.fn();
      passed++;
      console.log('  ✓ ' + t.name);
    } catch (err) {
      failed++;
      failures.push({ name: t.name, err: err });
      console.log('  ✗ ' + t.name + ' — ' + (err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n    ') : err));
    }
  }
  console.log('\n通过 ' + passed + ' / ' + (passed + failed) + ' 项');
  if (failed) {
    console.log('失败 ' + failed + ' 项：');
    failures.forEach(function (f) { console.log(' - ' + f.name + ': ' + (f.err && f.err.message)); });
    process.exit(1);
  }
  console.log('全部通过 ✓');
})();
