'use strict';
/* 《方鸟》CuBirds 规则引擎（纯逻辑，无 DOM）
   浏览器：window.CuBirds；Node：module.exports
   动作：
     {type:'PLAY_SPECIES', species, row, side:'L'|'R'}
     {type:'REFILL', side:'L'|'R'}
     {type:'DRAW_TWO'} / {type:'SKIP_DRAW'}
     {type:'COMPLETE_FLOCK', species, size:'small'|'big'}
     {type:'END_TURN'}
   详见 SPEC.md */
(function (root) {
  var SPECIES = [
    { key: 'toucan',   name: '巨嘴鸟', color: '#F0B43E', count: 10, small: 3, big: 4 },
    { key: 'flamingo', name: '火烈鸟', color: '#F29BBB', count: 7,  small: 2, big: 3 },
    { key: 'owl',      name: '猫头鹰', color: '#D8A868', count: 10, small: 3, big: 4 },
    { key: 'parrot',   name: '鹦鹉',   color: '#E05A50', count: 13, small: 4, big: 6 },
    { key: 'duck',     name: '绿头鸭', color: '#3F9E82', count: 13, small: 4, big: 6 },
    { key: 'magpie',   name: '喜鹊',   color: '#4D7FC4', count: 17, small: 5, big: 7 },
    { key: 'robin',    name: '知更鸟', color: '#E2794B', count: 20, small: 6, big: 9 },
    { key: 'warbler',  name: '苇莺',   color: '#C9AC72', count: 20, small: 6, big: 9 }
  ];
  var TOTAL = SPECIES.reduce(function (a, s) { return a + s.count; }, 0);
  var LOG_MAX = 200;

  function hash32(x) {
    x = x >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x85EBCA6B) >>> 0;
    x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35) >>> 0;
    x ^= x >>> 16;
    return x >>> 0;
  }
  function rnd(S) {
    S.rngN = (S.rngN + 1) >>> 0;
    return hash32((S.seed ^ Math.imul(S.rngN, 0x9E3779B1)) >>> 0) / 4294967296;
  }
  function shuffle(S, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd(S) * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function newTurn() {
    return { played: false, species: null, row: -1, side: null, collected: 0, flockDone: false };
  }
  function ids(cards) { return cards.map(function (c) { return c.id; }); }
  function log(S, ev) {
    ev.i = S.seq;
    S.log.push(ev);
    if (S.log.length > LOG_MAX) S.log.splice(0, S.log.length - LOG_MAX);
  }
  function uniqCount(row) {
    var seen = {}, n = 0;
    for (var i = 0; i < row.length; i++) if (!seen[row[i].s]) { seen[row[i].s] = 1; n++; }
    return n;
  }

  function newGame(opts) {
    opts = opts || {};
    var names = (opts.names && opts.names.length) ? opts.names.slice() : ['你'];
    var n = names.length;
    if (n < 2 || n > 5) throw new Error('人数需 2–5');
    var seed = (opts.seed == null ? (Date.now() >>> 0) : opts.seed) >>> 0;
    var S = {
      v: 1, seed: seed, rngN: 0, rev: 1, seq: 0, round: 1,
      cur: 0, phase: 'play', over: null, turn: newTurn(), log: [], finalAt: null,
      players: names.map(function (name, i) {
        return { seat: i, name: name, ai: !!(opts.ai && opts.ai[i]), hand: [], collection: [], turns: 0 };
      }),
      rows: [[], [], [], []], draw: [], discard: []
    };
    var deck = [], id = 0;
    SPECIES.forEach(function (sp, si) {
      for (var k = 0; k < sp.count; k++) deck.push({ id: id++, s: si });
    });
    shuffle(S, deck);
    var stash = [];
    for (var r = 0; r < 4; r++) {
      while (S.rows[r].length < 3) {
        var c = deck.pop();
        if (S.rows[r].some(function (x) { return x.s === c.s; })) stash.push(c);
        else S.rows[r].push(c);
      }
    }
    S.draw = stash.concat(deck);
    shuffle(S, S.draw);
    var i, k;
    for (i = 0; i < n; i++) for (k = 0; k < 8; k++) S.players[i].hand.push(S.draw.pop());
    for (i = 0; i < n; i++) S.players[i].collection.push(S.draw.pop());
    log(S, { t: 'start', total: TOTAL });
    return S;
  }

  function drawOne(S) {
    if (!S.draw.length) {
      if (S.discard.length) {
        S.draw = S.discard;
        S.discard = [];
        shuffle(S, S.draw);
        log(S, { t: 'reshuffle', n: S.draw.length });
      } else return null;
    }
    return S.draw.pop();
  }

  function playSpecies(S, a) {
    if (S.phase !== 'play') throw new Error('当前不能出牌');
    var sp = a.species;
    if (!(sp >= 0 && sp < SPECIES.length)) throw new Error('非法鸟种');
    var p = S.players[S.cur];
    var cards = p.hand.filter(function (c) { return c.s === sp; });
    if (!cards.length) throw new Error('手上没有这种鸟');
    if (!(a.row >= 0 && a.row < 4)) throw new Error('非法行');
    if (a.side !== 'L' && a.side !== 'R') throw new Error('非法端');
    p.hand = p.hand.filter(function (c) { return c.s !== sp; });

    var row, removed = [], k = cards.length, i, j;
    if (a.side === 'L') {
      row = cards.concat(S.rows[a.row]);
      j = -1;
      for (i = k; i < row.length; i++) if (row[i].s === sp) { j = i; break; }
      if (j >= 0) {
        removed = row.slice(k, j);
        row = row.slice(0, k).concat(row.slice(j));
      }
    } else {
      var base = S.rows[a.row].length;
      row = S.rows[a.row].concat(cards);
      j = -1;
      for (i = base - 1; i >= 0; i--) if (row[i].s === sp) { j = i; break; }
      if (j >= 0) {
        removed = row.slice(j + 1, base);
        row = row.slice(0, j + 1).concat(row.slice(base));
      }
    }
    S.rows[a.row] = row;
    if (removed.length) p.hand = p.hand.concat(removed);
    S.turn.played = true;
    S.turn.species = sp;
    S.turn.row = a.row;
    S.turn.side = a.side;
    S.turn.collected = removed.length;
    log(S, { t: 'play', seat: S.cur, species: sp, row: a.row, side: a.side, cards: ids(cards), collected: ids(removed) });

    if (removed.length === 0) { S.phase = 'awaitDraw'; return; }
    S.phase = uniqCount(row) === 1 ? 'refill' : 'flock';
  }

  function doRefill(S, a) {
    if (S.phase !== 'refill') throw new Error('当前无需补牌');
    var side = a.side === 'L' ? 'L' : 'R';
    var row = S.rows[S.turn.row], added = [], guard = 0, c;
    while (uniqCount(row) < 2 && guard++ < TOTAL + 10) {
      c = drawOne(S);
      if (!c) break;
      if (side === 'L') row.unshift(c); else row.push(c);
      added.push(c);
    }
    log(S, { t: 'refill', row: S.turn.row, side: side, cards: ids(added) });
    S.phase = 'flock';
  }

  function doDraw(S, take) {
    if (S.phase !== 'awaitDraw') throw new Error('当前不能选择抽牌');
    var got = [], i, c;
    if (take) {
      for (i = 0; i < 2; i++) {
        c = drawOne(S);
        if (!c) break;
        got.push(c);
        S.players[S.cur].hand.push(c);
      }
    }
    log(S, { t: take ? 'draw2' : 'skipDraw', seat: S.cur, cards: ids(got) });
    S.phase = 'flock';
  }

  function completeFlock(S, a) {
    if (S.phase !== 'flock') throw new Error('当前不能完成鸟群');
    if (S.turn.flockDone) throw new Error('每回合最多完成一个鸟群');
    var sp = a.species, size = a.size, def = SPECIES[sp];
    if (!def) throw new Error('非法鸟种');
    if (size !== 'small' && size !== 'big') throw new Error('非法鸟群规模');
    var p = S.players[S.cur];
    var cards = p.hand.filter(function (c) { return c.s === sp; });
    var need = size === 'big' ? def.big : def.small;
    if (cards.length < need) throw new Error('鸟不够');
    var keep = size === 'big' ? 2 : 1;
    p.hand = p.hand.filter(function (c) { return c.s !== sp; });
    p.collection.push.apply(p.collection, cards.slice(0, keep));
    S.discard.push.apply(S.discard, cards.slice(keep));
    S.turn.flockDone = true;
    log(S, { t: 'flock', seat: S.cur, species: sp, size: size, kept: keep, n: cards.length });
    declareWin(S, S.cur);
  }

  function endTurn(S) {
    if (S.phase !== 'flock') throw new Error('请先完成出牌');
    var p = S.players[S.cur];
    log(S, { t: 'endTurn', seat: S.cur, empty: p.hand.length === 0 });
    p.turns++;
    /* 终局轮：所有玩家行动次数都达到宣告时的目标 → 正式结算 */
    if (S.finalAt != null && S.players.every(function (q) { return q.turns >= S.finalAt; })) {
      settleWins(S);
      return;
    }
    if (p.hand.length === 0) { roundEnd(S); return; }
    S.cur = (S.cur + 1) % S.players.length;
    S.turn = newTurn();
    S.phase = 'play';
  }

  function roundEnd(S) {
    var n = S.players.length, starter = S.cur, i, k, c;
    log(S, { t: 'roundEnd', seat: starter });
    S.players.forEach(function (p) {
      if (p.hand.length) { S.discard.push.apply(S.discard, p.hand); p.hand = []; }
    });
    for (i = 0; i < n; i++) {
      for (k = 0; k < 8; k++) {
        c = drawOne(S);
        if (!c) {
          if (S.finalAt != null) settleWins(S);
          else overByDeck(S);
          return;
        }
        S.players[i].hand.push(c);
      }
    }
    S.round++;
    S.cur = starter;
    S.turn = newTurn();
    S.phase = 'play';
    log(S, { t: 'roundStart', seat: starter, round: S.round });
  }

  function winReason(collection) {
    var counts = {}, distinct = 0, threes = 0, i, s;
    for (i = 0; i < collection.length; i++) {
      s = collection[i].s;
      if (!counts[s]) { counts[s] = 0; distinct++; }
      counts[s]++;
    }
    for (s in counts) if (counts[s] >= 3) threes++;
    if (distinct >= 7) return 'seven-species';
    if (threes >= 2) return 'two-flocks';
    return null;
  }

  /* 宣告获胜：不立刻结束，记下终局轮目标（每人行动次数持平后结算）
     目标只在首次宣告时锁定；终局轮内（含重发造成行动次数错位后）再有人宣告也不延长 */
  function declareWin(S, seat) {
    var reason = winReason(S.players[seat].collection);
    if (!reason) return false;
    if (S.finalAt == null) S.finalAt = S.players[seat].turns + 1;
    log(S, { t: 'declare', seat: seat, reason: reason, at: S.finalAt });
    return true;
  }

  function settleWins(S) {
    var seats = [], reasons = {};
    S.players.forEach(function (p, i) {
      var r = winReason(p.collection);
      if (r) { seats.push(i); reasons[i] = r; }
    });
    if (!seats.length) { overByDeck(S); return; }
    S.phase = 'over';
    S.over = { seats: seats, reason: 'win', reasons: reasons };
    log(S, { t: 'over', seats: seats, reason: 'win' });
  }

  function overByDeck(S) {
    var best = -1, seats = [];
    S.players.forEach(function (p, i) {
      var c = p.collection.length;
      if (c > best) { best = c; seats = [i]; }
      else if (c === best) seats.push(i);
    });
    S.phase = 'over';
    S.over = { seats: seats, reason: 'deck', counts: S.players.map(function (p) { return p.collection.length; }) };
    log(S, { t: 'over', seats: seats, reason: 'deck' });
  }

  function applyAction(S, a) {
    if (!S || S.phase === 'over') throw new Error('对局已结束');
    if (!a || typeof a.type !== 'string') throw new Error('非法动作');
    switch (a.type) {
      case 'PLAY_SPECIES': playSpecies(S, a); break;
      case 'REFILL': doRefill(S, a); break;
      case 'DRAW_TWO': doDraw(S, true); break;
      case 'SKIP_DRAW': doDraw(S, false); break;
      case 'COMPLETE_FLOCK': completeFlock(S, a); break;
      case 'END_TURN': endTurn(S); break;
      default: throw new Error('未知动作 ' + a.type);
    }
    S.rev++; S.seq++;
    return S;
  }

  function legalActions(S) {
    var out = [], i, r, s, c, seen, cnt, def, hand;
    if (!S || S.phase === 'over') return out;
    if (S.phase === 'play') {
      hand = S.players[S.cur].hand;
      seen = {};
      for (i = 0; i < hand.length; i++) {
        c = hand[i];
        if (seen[c.s]) continue;
        seen[c.s] = 1;
        for (r = 0; r < 4; r++) {
          out.push({ type: 'PLAY_SPECIES', species: c.s, row: r, side: 'L' });
          out.push({ type: 'PLAY_SPECIES', species: c.s, row: r, side: 'R' });
        }
      }
    } else if (S.phase === 'refill') {
      out.push({ type: 'REFILL', side: 'L' });
      out.push({ type: 'REFILL', side: 'R' });
    } else if (S.phase === 'awaitDraw') {
      out.push({ type: 'DRAW_TWO' });
      out.push({ type: 'SKIP_DRAW' });
    } else if (S.phase === 'flock') {
      if (!S.turn.flockDone) {
        hand = S.players[S.cur].hand;
        cnt = {};
        for (i = 0; i < hand.length; i++) cnt[hand[i].s] = (cnt[hand[i].s] || 0) + 1;
        for (s in cnt) {
          def = SPECIES[s];
          if (cnt[s] >= def.small) out.push({ type: 'COMPLETE_FLOCK', species: +s, size: 'small' });
          if (cnt[s] >= def.big) out.push({ type: 'COMPLETE_FLOCK', species: +s, size: 'big' });
        }
      }
      out.push({ type: 'END_TURN' });
    }
    return out;
  }

  function viewFor(S, seat) {
    var v = JSON.parse(JSON.stringify(S));
    v.players.forEach(function (p, i) {
      if (i !== seat) { p.handCount = p.hand.length; p.hand = []; }
    });
    return v;
  }

  function collectionStats(collection) {
    var counts = {}, out = [];
    collection.forEach(function (c) { counts[c.s] = (counts[c.s] || 0) + 1; });
    Object.keys(counts).forEach(function (s) {
      out.push({ species: +s, count: counts[s], def: SPECIES[s] });
    });
    out.sort(function (a, b) { return b.count - a.count || a.species - b.species; });
    return out;
  }

  var API = {
    SPECIES: SPECIES, TOTAL: TOTAL,
    newGame: newGame, applyAction: applyAction, legalActions: legalActions,
    viewFor: viewFor, winReason: winReason, collectionStats: collectionStats
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.CuBirds = API;
})(typeof window !== 'undefined' ? window : null);
