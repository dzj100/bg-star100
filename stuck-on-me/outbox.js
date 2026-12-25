/* 贴我头上 · 无丢失发件箱：意图持久化与已落库结果判定（纯逻辑，无 DOM 依赖） */
(function (root) {
  'use strict';

  var DEFAULT_MAX_AGE = 30000;

  function memStorage() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; }
    };
  }

  function browserStorage() {
    try {
      if (root && root.localStorage) return root.localStorage;
    } catch (e) { /* ignore */ }
    return memStorage();
  }

  function txOf(state) {
    if (!state || typeof state !== 'object') return null;
    function ok(tx) {
      return !!(tx && typeof tx === 'object' && Number(tx.v) === 2 && isFinite(Number(tx.seq)));
    }
    if (state.turn && ok(state.turn.tx)) return state.turn.tx;
    if (state.roundResult && ok(state.roundResult.tx)) return state.roundResult.tx;
    if (ok(state.tx)) return state.tx;
    return null;
  }

  function accepted(item, tx) {
    return {
      status: 'accepted',
      winnerKind: item.kind,
      winnerId: item.id,
      seq: tx ? Number(tx.seq) || null : null
    };
  }

  function rejected(item, winnerKind, reason) {
    return {
      status: 'rejected',
      winnerKind: winnerKind || 'other',
      reason: reason || (winnerKind === 'timeout' ? 'timeout' : 'superseded')
    };
  }

  function expired() {
    return { status: 'expired', winnerKind: 'expired', reason: 'expired' };
  }

  function payloadMatches(state, item, seat) {
    if (item.kind === 'ask') {
      var rec = state && state.asks && state.asks[seat];
      var q = rec && rec.text != null ? String(rec.text) : '';
      if (!q && state && state.turn && state.turn.question != null) q = String(state.turn.question);
      return String(item.payload == null ? '' : item.payload).trim() === q.trim();
    }
    if (item.kind === 'guess') {
      var rec2 = state && state.acts && state.acts[seat];
      var w = rec2 && rec2.word != null ? String(rec2.word) : '';
      return String(item.payload == null ? '' : item.payload).trim() === w.trim();
    }
    if (item.kind === 'pass') {
      var rec3 = state && state.acts && state.acts[seat];
      return !!(rec3 && rec3.type === 'pass');
    }
    return true;
  }

  function create(opts) {
    opts = opts || {};
    var storage = opts.storage || browserStorage();
    var keyPrefix = opts.keyPrefix || 'stuckonme-outbox-';
    var nowFn = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    var maxAge = Number(opts.maxAgeMs) > 0 ? Number(opts.maxAgeMs) : DEFAULT_MAX_AGE;
    var idGen = typeof opts.idGen === 'function' ? opts.idGen : null;
    var idSeq = 0;

    function keyOf(room) { return keyPrefix + String(room || 'local'); }

    function read(room) {
      var raw = null;
      try { raw = storage.getItem(keyOf(room)); } catch (e) { raw = null; }
      if (!raw) return [];
      try {
        var arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr.filter(function (x) { return x && typeof x === 'object'; }) : [];
      } catch (e) {
        return [];
      }
    }

    function write(room, items) {
      try {
        if (!items || !items.length) storage.removeItem(keyOf(room));
        else storage.setItem(keyOf(room), JSON.stringify(items));
      } catch (e) { /* 存储配额不足时退化为内存态重试，不阻塞游戏 */ }
    }

    function makeId(seat, kind) {
      if (idGen) return idGen(seat, kind);
      idSeq += 1;
      var rnd = Math.floor(Math.random() * 0x100000).toString(36);
      return (seat == null ? 0 : Number(seat)) + '-' + nowFn().toString(36) + '-' + idSeq + '-' + rnd + '-' + String(kind || 'x');
    }

    function list(room) { return read(room); }

    function pending(room) {
      return read(room).filter(function (x) { return x.status === 'pending'; });
    }

    function hasPendingTransition(room) {
      var arr = pending(room);
      for (var i = 0; i < arr.length; i++) {
        var k = arr[i].kind;
        if (k === 'ask' || k === 'pass' || k === 'guess') return true;
      }
      return false;
    }

    function enqueue(room, item) {
      if (!item || typeof item !== 'object') return null;
      var items = read(room);
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === item.id && items[i].status === 'pending') return items[i];
      }
      var it = {};
      Object.keys(item).forEach(function (k) { it[k] = item[k]; });
      if (!it.id) it.id = makeId(it.seat, it.kind);
      it.status = 'pending';
      it.attempts = Number(it.attempts) || 0;
      it.createdAt = Number(it.createdAt) || nowFn();
      it.updatedAt = nowFn();
      items.push(it);
      write(room, items);
      return it;
    }

    function update(room, id, patch) {
      var items = read(room);
      var hit = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === id && items[i].status === 'pending') {
          Object.keys(patch || {}).forEach(function (k) { items[i][k] = patch[k]; });
          items[i].updatedAt = nowFn();
          hit = items[i];
          break;
        }
      }
      if (hit) write(room, items);
      return hit;
    }

    function markAttempt(room, id) {
      var items = read(room);
      var hit = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === id && items[i].status === 'pending') {
          items[i].attempts = (Number(items[i].attempts) || 0) + 1;
          items[i].lastAttemptAt = nowFn();
          hit = items[i];
          break;
        }
      }
      if (hit) write(room, items);
      return hit;
    }

    function discard(room, id) {
      var items = read(room).filter(function (x) { return x.id !== id; });
      write(room, items);
    }

    function clearRoom(room) {
      write(room, []);
    }

    function isAtBase(item, state) {
      if (!item || !state) return false;
      if (item.baseGameNo != null && Number(state.gameNo) !== Number(item.baseGameNo)) return false;
      if (item.baseRound != null && Number(state.round) !== Number(item.baseRound)) return false;
      if (item.basePhase && state.phase !== item.basePhase) return false;
      if (item.baseTurnN != null) {
        if (!state.turn || Number(state.turn.n) !== Number(item.baseTurnN)) return false;
        if (item.baseStep && state.turn.step !== item.baseStep) return false;
      }
      var tx = txOf(state);
      if (item.baseSeq != null && tx && Number(tx.seq) > Number(item.baseSeq)) return false;
      return true;
    }

    function evaluate(item, state, opt) {
      opt = opt || {};
      var committed = !!opt.committed;
      var now = nowFn();
      var isExpired = now - (Number(item.createdAt) || now) > maxAge;
      var seat = Number(item.seat);
      var tx = txOf(state);
      var txV2 = !!(tx && Number(tx.v) === 2);
      var baseSeq = Number(item.baseSeq) || 0;
      var genMoved = !!state && (
        (item.baseGameNo != null && Number(state.gameNo) !== Number(item.baseGameNo)) ||
        (item.baseRound != null && Number(state.round) !== Number(item.baseRound))
      );
      var phaseMoved = !!state && !!item.basePhase && state.phase !== item.basePhase;
      var turnMoved = !!state && item.baseTurnN != null && (
        !state.turn || Number(state.turn.n) !== Number(item.baseTurnN)
      );

      if (item.kind === 'answer' || item.kind === 'ready') {
        var mapKey = item.kind === 'answer' ? 'answers' : 'ready';
        var rec = state && state[mapKey] && state[mapKey][item.seat];
        if (committed) {
          if (rec && rec.id && rec.id === item.id) return accepted(item);
          if (rec && item.recordC != null && rec.id !== item.id && Number(rec.c) > Number(item.recordC)) {
            return rejected(item, 'other', 'superseded');
          }
          if (item.kind === 'ready') {
            if (genMoved || phaseMoved) return accepted(item);
          } else {
            var curN = state && state.turn ? Number(state.turn.n) : 0;
            if (!state || genMoved || state.phase !== 'playing' ||
              (item.baseTurnN != null && curN !== Number(item.baseTurnN))) {
              return rejected(item, 'timeout', 'timeout');
            }
          }
        } else if (state) {
          if (rec && rec.id && rec.id !== item.id && item.recordC != null && Number(rec.c) > Number(item.recordC)) {
            return rejected(item, 'other', 'superseded');
          }
          if (item.kind === 'ready') {
            if (genMoved || phaseMoved) return accepted(item);
          } else if (genMoved || state.phase !== 'playing' || turnMoved) {
            return rejected(item, 'timeout', 'timeout');
          }
        }
        return isExpired ? expired() : { status: 'pending' };
      }

      if (txV2) {
        var winnerKind = tx.kind || 'other';
        var timeoutLike = winnerKind === 'timeout';
        if (item.mode === 'record') {
          // 兼容回退：本地只写记录，房主处理后会盖自己的 tx
          if (committed) {
            var rmapC = item.kind === 'ask' ? 'asks' : 'acts';
            var recC = state && state[rmapC] && state[rmapC][seat];
            if (recC && recC.id === item.id &&
              (item.baseTurnN == null || recC.n == null || Number(recC.n) === Number(item.baseTurnN))) {
              return accepted(item, tx);
            }
          }
          var txBaseTurn = tx.base && tx.base.turnN != null ? Number(tx.base.turnN) : null;
          var byMatch = Number(tx.by) === seat && winnerKind === item.kind &&
            Number(tx.seq) >= baseSeq + 1 &&
            (item.baseTurnN == null || txBaseTurn == null || txBaseTurn === Number(item.baseTurnN)) &&
            payloadMatches(state, item, seat);
          if (byMatch) return accepted(item, tx);
          if (Number(tx.seq) >= baseSeq + 1) {
            return rejected(item, winnerKind, timeoutLike ? 'timeout' : 'superseded');
          }
        } else {
          if (tx.id === item.id) {
            if (committed) return accepted(item, tx);
            return isExpired ? expired() : { status: 'pending' };
          }
          if (committed && (item.kind === 'ask' || item.kind === 'pass' || item.kind === 'guess')) {
            var mapKey = item.kind === 'ask' ? 'asks' : 'acts';
            var ownRec = state && state[mapKey] && state[mapKey][seat];
            if (ownRec && ownRec.id === item.id && payloadMatches(state, item, seat)) return accepted(item, tx);
          }
          if (Number(tx.seq) >= baseSeq + 1) {
            return rejected(item, winnerKind, timeoutLike ? 'timeout' : 'superseded');
          }
        }
      }

      if (item.mode === 'record') {
        var rmap = item.kind === 'ask' ? 'asks' : 'acts';
        var rec2 = state && state[rmap] && state[rmap][item.seat];
        var match = !!(rec2 && rec2.id === item.id &&
          (item.baseTurnN == null || rec2.n == null || Number(rec2.n) === Number(item.baseTurnN)));
        if (match && committed) return accepted(item);
      }

      if (state && (genMoved || phaseMoved || turnMoved)) {
        var mk = tx && tx.kind ? tx.kind : 'timeout';
        return rejected(item, mk, mk === 'timeout' ? 'timeout' : 'superseded');
      }

      return isExpired ? expired() : { status: 'pending' };
    }

    function sync(room, state, opt) {
      var items = read(room);
      var keep = [];
      var resolved = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it || it.status !== 'pending') continue;
        var res = evaluate(it, state, opt);
        if (res && (res.status === 'accepted' || res.status === 'rejected' || res.status === 'expired')) {
          var done = {};
          Object.keys(it).forEach(function (k) { done[k] = it[k]; });
          done.status = res.status;
          done.result = res;
          done.resolvedAt = nowFn();
          resolved.push(done);
        } else {
          keep.push(it);
        }
      }
      if (resolved.length) write(room, keep);
      return { pending: keep, resolved: resolved };
    }

    return {
      maxAgeMs: maxAge,
      makeId: makeId,
      list: list,
      pending: pending,
      hasPendingTransition: hasPendingTransition,
      enqueue: enqueue,
      update: update,
      markAttempt: markAttempt,
      discard: discard,
      clearRoom: clearRoom,
      isAtBase: isAtBase,
      evaluate: evaluate,
      sync: sync,
      txOf: txOf
    };
  }

  var api = { create: create, txOf: txOf };
  root.SOM_OUTBOX = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
