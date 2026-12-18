'use strict';
/* 《方鸟》AI：单档启发式决策（只读公共信息与自己手牌）
   浏览器：window.CuBirdsAI；Node：module.exports
   接口：CuBirdsAI.chooseAction(S, seat) -> action */
(function (root) {
  var CB = (typeof module !== 'undefined' && module.exports) ? require('./game.js') : root.CuBirds;

  function clone(S) { return JSON.parse(JSON.stringify(S)); }

  function collectionScore(col) {
    var cnt = {}, distinct = 0, threes = 0, pairs = 0;
    col.forEach(function (c) { cnt[c.s] = (cnt[c.s] || 0) + 1; });
    Object.keys(cnt).forEach(function (s) {
      distinct++;
      if (cnt[s] >= 3) threes++;
      else if (cnt[s] >= 2) pairs++;
    });
    return col.length * 40 + distinct * 14 + pairs * 26 + threes * 110;
  }

  function handPotential(S, seat) {
    var cnt = {}, v = 0;
    S.players[seat].hand.forEach(function (c) { cnt[c.s] = (cnt[c.s] || 0) + 1; });
    Object.keys(cnt).forEach(function (s) {
      var def = CB.SPECIES[s];
      v += Math.min(cnt[s], def.big) * 6;
      if (cnt[s] >= def.small) v += 24;
      if (cnt[s] >= def.big) v += 30;
    });
    return v;
  }

  function score(S, me) {
    if (S.phase === 'over') {
      return S.over.seats.indexOf(me) >= 0 ? 1e9 : -1e9;
    }
    var v = collectionScore(S.players[me].collection) + handPotential(S, me);
    S.players.forEach(function (p, i) {
      if (i === me) return;
      v -= collectionScore(p.collection) * 0.45;
      if (p.hand.length >= 10) v -= 6;
    });
    return v;
  }

  function pickPlay(S, me) {
    var acts = CB.legalActions(S).filter(function (a) { return a.type === 'PLAY_SPECIES'; });
    var best = null, bestV = -Infinity;
    for (var i = 0; i < acts.length; i++) {
      var a = acts[i], T = clone(S), v;
      CB.applyAction(T, a);
      v = score(T, me) + a.row * 0.01 + (a.side === 'L' ? 0 : 0.005);
      if (v > bestV) { bestV = v; best = a; }
    }
    return best || { type: 'END_TURN' };
  }

  function pickRefill(S) {
    var row = S.rows[S.turn.row];
    return { type: 'REFILL', side: row.length % 2 ? 'L' : 'R' };
  }

  function pickDraw(S, me) {
    var p = S.players[me];
    if (p.hand.length > 0) return { type: 'DRAW_TWO' };
    var oppHand = 0, oppCol = 0, myCol = p.collection.length;
    S.players.forEach(function (q, i) {
      if (i === me) return;
      oppHand += q.hand.length;
      if (q.collection.length > oppCol) oppCol = q.collection.length;
    });
    if (oppHand >= 10 && myCol <= oppCol) return { type: 'SKIP_DRAW' };
    return { type: 'DRAW_TWO' };
  }

  function pickFlock(S, me) {
    var acts = CB.legalActions(S).filter(function (a) { return a.type === 'COMPLETE_FLOCK'; });
    var best = null, bestV = -Infinity;
    for (var i = 0; i < acts.length; i++) {
      var T = clone(S);
      CB.applyAction(T, acts[i]);
      var v = score(T, me);
      if (v > bestV) { bestV = v; best = acts[i]; }
    }
    return best || { type: 'END_TURN' };
  }

  function chooseAction(S, seat) {
    if (!S || S.phase === 'over') return null;
    if (S.phase === 'play') return pickPlay(S, seat);
    if (S.phase === 'refill') return pickRefill(S);
    if (S.phase === 'awaitDraw') return pickDraw(S, seat);
    if (S.phase === 'flock') return pickFlock(S, seat);
    return null;
  }

  var API = { chooseAction: chooseAction, score: score };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.CuBirdsAI = API;
})(typeof window !== 'undefined' ? window : null);
