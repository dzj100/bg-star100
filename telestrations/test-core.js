/* test-core.js — 传情画意OL 规则引擎单元测试（纯 Node） */
'use strict';

const G = require('./game.js');
const CV = require('./canvas.js');
const W = require('./words.js');

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, msg) {
  if (cond) { passed += 1; return; }
  failed += 1;
  failures.push(msg);
  console.error('  FAIL: ' + msg);
}
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  ok(a === b, msg + ' (actual=' + a + ', expected=' + b + ')');
}
function section(name) { console.log('\n# ' + name); }

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function seats(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push({ seatIndex: i, name: '玩家' + i });
  return out;
}
function newGame(n, opts) {
  opts = opts || {};
  return G.createGame({
    seats: seats(n || 3),
    wordMode: opts.wordMode || 'cards',
    timed: opts.timed !== undefined ? opts.timed : true,
    gameNo: opts.gameNo || 1,
    bank: W,
    rng: makeRng(opts.seed || 7),
    now: opts.now !== undefined ? opts.now : 1000,
  });
}
const TINY_DRAWING = { v: 1, strokes: [{ c: 0, w: 1, p: G.encodePoints([[10, 10], [20, 20]]) }] };
function textPage(author, text, missing) {
  return missing ? { author, missing: true, text: null } : { author, missing: false, text };
}
function drawPage(author, missing) {
  return missing ? { author, missing: true, drawing: null } : { author, missing: false, drawing: JSON.parse(JSON.stringify(TINY_DRAWING)) };
}
function submitPayload(S, seat) {
  const pf = G.pageFor(S, seat, S.step);
  if (pf.kind === 'draw') return { kind: 'draw', drawing: JSON.parse(JSON.stringify(TINY_DRAWING)) };
  return { kind: pf.kind, text: '答案' + seat + '步骤' + S.step };
}
function act(S, seat, type, payload, now) {
  return G.makeAct(seat, type, payload, now || 1234, S.stageSeq);
}
function doAct(S, seat, type, payload, now) {
  return G.applyAct(S, act(S, seat, type, payload, now), { bank: W, rng: makeRng(3), now: now || 1234 });
}
function submitAll(S, now, texts) {
  const active = G.activeSeats(S);
  let last;
  for (let i = 0; i < active.length; i++) {
    const seat = active[i];
    const payload = submitPayload(S, seat);
    if (texts && texts[seat] !== undefined) payload.text = texts[seat];
    last = doAct(S, seat, 'submit', payload, (now || 1234) + i);
    ok(last.accepted, 'submitAll seat ' + seat + ' step ' + S.step + ' accepted, got ' + last.reason);
  }
  return last;
}
function makeScoringState() {
  const S = newGame(5, { timed: false, wordMode: 'free', now: 100 });
  S.wordMode = 'free'; S.wordOffers = {};
  S.albums.forEach(function (a, j) {
    a.pages = new Array(5).fill(null);
    for (let k = 0; k < 5; k++) a.pages[k] = { author: G.authorOf(S, j, k), missing: true, text: null };
  });
  return S;
}
function setAlbumTexts(S, j, texts, draws) {
  for (let k = 0; k < S.order.length; k++) {
    if (k % 2 === 1) {
      const has = draws && draws[k] === true;
      S.albums[j].pages[k] = has ? drawPage(G.authorOf(S, j, k)) : drawPage(G.authorOf(S, j, k), true);
    } else {
      const t = texts[k];
      S.albums[j].pages[k] = (t === null || t === undefined)
        ? textPage(G.authorOf(S, j, k), null, true)
        : textPage(G.authorOf(S, j, k), t);
    }
  }
}

/* ============================================================
   1. 词库
   ============================================================ */
section('1. 词库');
ok(!!W, 'CQ_WORDS exists');
ok(W.defaultMode === 'cards', 'defaultMode cards');
const expectedCats = {
  classic: ['经典', 300], internet: ['网络', 100], idiom: ['成语', 100],
  fairy: ['童话与神话', 90], anime: ['动漫', 90],
};
eq(W.categories.map(c => c.id), ['classic', 'internet', 'idiom', 'fairy', 'anime'], 'category ids order');
const allSet = new Set();
const allList = [];
for (const c of W.categories) {
  const spec = expectedCats[c.id];
  ok(!!spec, 'known category ' + c.id);
  ok(c.name === spec[0], 'category name ' + c.id + ' = ' + c.name);
  ok(c.words.length >= spec[1], c.id + ' words >= ' + spec[1] + ' (got ' + c.words.length + ')');
  const localSet = new Set();
  for (const w of c.words) {
    ok(typeof w === 'string', c.id + ' word string');
    const len = Array.from(w).length;
    ok(len >= 2 && len <= 4, 'word length 2..4: ' + w);
    ok(!/\s/.test(w), 'word no whitespace: ' + w);
    ok(!localSet.has(w), 'no duplicate in category: ' + w);
    ok(!allSet.has(w), 'no global duplicate: ' + w);
    localSet.add(w); allSet.add(w); allList.push(w);
  }
}
ok(allList.length >= 900 && allList.length <= 1200, 'total words 900..1200 (got ' + allList.length + ')');
const allWords = W.allWords();
eq(allWords.length, new Set(allWords).size, 'allWords deduped');
eq(allWords.length, allList.length, 'allWords total');
eq(W.categoryById('idiom').name, '成语', 'categoryById');
eq(W.categoryById('nope'), null, 'categoryById invalid null');
eq(W.categoryName('anime'), '动漫', 'categoryName');
eq(W.categoryName('nope'), '', 'categoryName invalid empty');

/* ============================================================
   2. 等候态与设置
   ============================================================ */
section('2. 等候态与设置');
eq(G.normalizePending({}), { wordMode: 'cards', timed: true }, 'normalizePending defaults');
eq(G.normalizePending({ wordMode: 'free', timed: false }), { wordMode: 'free', timed: false }, 'normalizePending valid');
eq(G.normalizePending({ wordMode: 'xxx', timed: 'no' }), { wordMode: 'cards', timed: true }, 'normalizePending invalid fallback');
eq(G.normalizePending(null), { wordMode: 'cards', timed: true }, 'normalizePending null');
const ws = G.createWaitingState({ gameNo: 3, wordMode: 'free', timed: false });
eq(ws, { schema: 1, phase: 'waiting', gameNo: 3, pending: { wordMode: 'free', timed: false } }, 'createWaitingState fields');
ok(G.startAllowed(seats(3)), 'startAllowed 3');
ok(G.startAllowed(seats(10)), 'startAllowed 10');
ok(!G.startAllowed(seats(2)), 'startAllowed 2 false');
ok(!G.startAllowed(seats(11)), 'startAllowed 11 false');
ok(G.startAllowed(3) && !G.startAllowed(2) && G.startAllowed(10), 'startAllowed numeric');
ok(G.createGame({ seats: seats(2), wordMode: 'cards', timed: true, bank: W, rng: makeRng(1), now: 1000 }) === null, 'createGame rejects 2 players');
ok(G.createGame({ seats: seats(11), wordMode: 'cards', timed: true, bank: W, rng: makeRng(1), now: 1000 }) === null, 'createGame rejects 11 players');
ok(G.createGame({ seats: seats(3), wordMode: 'bad', timed: true, bank: W, rng: makeRng(1), now: 1000 }) === null, 'createGame rejects bad wordMode');
ok(G.createGame({ seats: seats(3), wordMode: 'cards', timed: 'yes', bank: W, rng: makeRng(1), now: 1000 }) === null, 'createGame rejects bad timed');
ok(G.createGame({ seats: [{ seatIndex: 0, name: 'A' }, { seatIndex: 0, name: 'B' }, { seatIndex: 1, name: 'C' }], wordMode: 'free', timed: false, rng: makeRng(1), now: 1000 }) === null, 'createGame rejects duplicate seat');
const gT = newGame(4, { timed: true, now: 5000 });
eq(gT.phase, 'PROMPT', 'createGame enters PROMPT');
eq(gT.step, 0, 'step 0');
eq(gT.order, [0, 1, 2, 3], 'order ascending');
eq(gT.gameNo, 1, 'gameNo');
ok(gT.stageSeq >= 1, 'stageSeq init');
eq(gT.deadline, 5000 + 90000, 'timed deadline now+90000');
eq(gT.hostNow, 5000, 'hostNow now');
eq(gT.albums.length, 4, 'N albums');
eq(gT.albums[2].owner, 2, 'album owner order[j]');
eq(gT.albums[2].pages.length, 4, 'N pages each');
const gU = newGame(3, { timed: false, now: 5000 });
eq(gU.deadline, null, 'untimed deadline null');
eq(gU.wordOffers['0'].length, 9, 'cards 9 offers seat0');
eq(gU.wordOffers['1'].length, 9, 'cards 9 offers seat1');
eq(gU.wordOffers['2'].length, 9, 'cards 9 offers seat2');
ok(!('deck' in gU) && !('deckCursor' in gU) && !('wordRerolls' in gU), 'no deck/deckCursor/wordRerolls state');
ok(!('revealSeen' in gU) && !('result' in gU), 'no revealSeen/result state');
const gF = newGame(3, { wordMode: 'free', timed: false });
eq(gF.wordOffers, {}, 'free wordOffers empty');
ok(!('wordRerolls' in gF) && !('deck' in gF), 'free mode no deck fields');
eq(gF.wordMode, 'free', 'free wordMode');
eq(gF.timed, false, 'timed false stored');
eq(gT.names, { 0: '玩家0', 1: '玩家1', 2: '玩家2', 3: '玩家3' }, 'names snapshot');
const gN = G.createGame({ names: { 0: '甲', 1: '乙', 2: '丙' }, wordMode: 'free', timed: false, gameNo: 5, rng: makeRng(2), now: 10 });
eq(gN.order, [0, 1, 2], 'createGame names map order');
eq(gN.gameNo, 5, 'gameNo provided');
const gNext = newGame(3, { gameNo: 2 });
eq(gNext.gameNo, 2, 'gameNo increments when passed');

/* ============================================================
   3. 预发词卡 / 本地换一组
   ============================================================ */
section('3. 预发词卡 / 本地换一组');
{
  eq(G.ACT_TYPES, ['submit'], 'only submit act remains');
  const S = newGame(3, { wordMode: 'cards', timed: false, now: 100 });
  const allIds = [];
  for (const key of ['0', '1', '2']) {
    const offers = S.wordOffers[key];
    eq(offers.length, 9, 'seat ' + key + ' pre-dealt 9 cards');
    for (let g = 0; g < 3; g++) {
      const group = offers.slice(g * 3, g * 3 + 3);
      const texts = group.map(o => o.text);
      eq(new Set(texts).size, 3, 'seat ' + key + ' group ' + g + ' has 3 distinct words');
      for (const o of group) {
        ok(typeof o.id === 'string' && o.id.length > 0, 'offer has id');
        ok(typeof o.text === 'string' && o.text.length > 0, 'offer has text');
        allIds.push(o.id);
      }
    }
  }
  eq(new Set(allIds).size, 27, 'all pre-dealt card ids unique');
  const offersBefore = JSON.stringify(S.wordOffers);
  // 换词不再走网络/引擎动作：旧 rerollWords 一律无效
  const rr = doAct(S, 0, 'rerollWords', {});
  ok(!rr.accepted && rr.reason === 'INVALID_ACT', 'rerollWords act removed');
  eq(JSON.stringify(S.wordOffers), offersBefore, 'invalid reroll act leaves wordOffers unchanged');
  const F = newGame(3, { wordMode: 'free', timed: false });
  eq(F.wordOffers, {}, 'free mode has no offers');
  const rf = doAct(F, 0, 'rerollWords', {});
  ok(!rf.accepted && rf.reason === 'INVALID_ACT', 'free rerollWords rejected');
  // 预发词卡不随提交、阶段推进变化
  const okSub = doAct(S, 0, 'submit', { kind: 'prompt', text: '我的题' }, 200);
  ok(okSub.accepted, 'prompt submit accepted');
  eq(JSON.stringify(S.wordOffers), offersBefore, 'wordOffers unchanged after submit');
  const S2 = newGame(3, { wordMode: 'cards', timed: false, now: 100 });
  const offersBefore2 = JSON.stringify(S2.wordOffers);
  submitAll(S2, 300);
  eq(S2.phase, 'TASK', 'advanced to TASK');
  eq(JSON.stringify(S2.wordOffers), offersBefore2, 'wordOffers unchanged after stage advance');
  // stageSeq 不匹配的旧 submit 仍拒绝
  const oldAct = G.makeAct(0, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 999, S2.stageSeq - 1);
  const rs = G.applyAct(S2, oldAct, { bank: W, rng: makeRng(1), now: 999 });
  ok(!rs.accepted && rs.reason === 'STALE_STAGE', 'stale submit rejected');
  // 小词库循环发牌，每组仍 3 张且组内不重复
  const small = G.createGame({ seats: seats(3), wordMode: 'cards', timed: false, gameNo: 1, bank: ['甲', '乙', '丙'], rng: makeRng(1), now: 100 });
  ok(!!small, 'small bank game created');
  for (const key of ['0', '1', '2']) {
    const offers = small.wordOffers[key];
    eq(offers.length, 9, 'small bank seat ' + key + ' gets 9 cards');
    for (let g = 0; g < 3; g++) {
      eq(new Set(offers.slice(g * 3, g * 3 + 3).map(o => o.text)).size, 3, 'small bank group ' + g + ' distinct');
    }
  }
  ok(G.createGame({ seats: seats(3), wordMode: 'cards', timed: false, gameNo: 1, bank: ['甲', '乙'], rng: makeRng(1), now: 100 }) === null, 'bank < 3 rejects cards');
}

/* ============================================================
   4. 文本校验
   ============================================================ */
section('4. 文本校验');
eq(G.normalizeText('  骑\n着 恐龙\t去上班  '), '骑着 恐龙 去上班', 'normalizeText strip newline/trim/collapse');
eq(G.normalizeText('a\n\n b'), 'a b', 'normalizeText multiple newlines');
eq(G.validateText(' 你好 ').text, '你好', 'validateText trims');
ok(!G.validateText('').ok, 'empty rejected');
ok(!G.validateText('   \n  ').ok, 'blank rejected');
ok(!G.validateText(null).ok, 'null rejected');
ok(!G.validateText(123).ok, 'non-string rejected');
ok(G.validateText('一'.repeat(40)).ok, '40 chars accepted');
ok(!G.validateText('一'.repeat(41)).ok, '41 chars rejected');
ok(G.validateText('一\n二').ok, 'newline stripped before length');
ok(G.validateText('😀'.repeat(40)).ok, 'unicode char count 40 emoji accepted');
ok(!G.validateText('😀'.repeat(41)).ok, 'unicode char count 41 emoji rejected');

/* ============================================================
   5. 画作编码与校验
   ============================================================ */
section('5. 画作编码与校验');
{
  const pts2 = [[0, 0], [1023, 1023]];
  eq(G.decodePoints(G.encodePoints(pts2)), pts2, 'encode/decode boundary 0/1023');
  eq(G.decodePoints(G.encodePoints([[1024, 1024], [0, 0]])), [[1023, 1023], [0, 0]], '1024 clamps to 1023');
  const pts1 = [[512, 256]];
  eq(G.decodePoints(G.encodePoints(pts1)), pts1, 'encode/decode 1 point');
  const odd = [[1, 2], [1023, 4], [0, 1023]];
  eq(G.decodePoints(G.encodePoints(odd)), odd, 'encode/decode odd 3 points');
  const even = [[1, 2], [3, 4], [5, 6], [1024, 0]];
  eq(G.decodePoints(G.encodePoints(even)), [[1, 2], [3, 4], [5, 6], [1023, 0]], 'encode/decode even 4 points');
  const many = [];
  for (let i = 0; i < 128; i++) many.push([i * 8, (i * 13) % 1024]);
  const enc = G.encodePoints(many);
  eq(G.decodePoints(enc), many, 'encode/decode 128 points');
  ok(enc.charAt(0) === '~', '128 smooth points use compact encoding');
  ok(enc.length < Math.ceil(128 * 20 / 6), 'compact encoding shorter than legacy 20bit');
  ok(!/[=+/]/.test(enc), 'encoded points no padding or +/');
  // 旧版 p 兼容：固定 20bit 位流仍可解码且校验通过
  eq(G.decodePoints('CihAAQU'), [[10, 10], [20, 20]], 'legacy p decodes (G)');
  eq(CV.decodePoints('CihAAQU'), [[10, 10], [20, 20]], 'legacy p decodes (CV)');
  eq(G.decodePoints('AAAQQAD__w8'), [[0, 0], [1, 1], [1023, 1023]], 'legacy 3-point p decodes');
  ok(CV.encodePoints([[10, 10], [20, 20]]) === 'CihAAQU', 'short 2-point stroke keeps legacy format');
  ok(G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: 'CihAAQU' }] }).ok, 'legacy drawing passes validateDrawing');
  function throws(fn) { try { fn(); return false; } catch (e) { return true; } }
  ok(throws(() => G.decodePoints('!!!')), 'invalid base64url chars rejected');
  ok(throws(() => G.decodePoints('A')), 'truncated base64url length rejected');
  ok(throws(() => G.decodePoints('AB')), 'invalid padding bits rejected');
  ok(throws(() => G.decodePoints('AAA')), 'non-canonical length rejected');
  ok(throws(() => G.decodePoints('AAAAA')), 'extra zero bytes rejected');
  ok(throws(() => G.decodePoints('~')), 'empty compact payload rejected');
  ok(throws(() => G.decodePoints('~AAA')), 'truncated compact payload rejected');
  ok(throws(() => G.decodePoints('~Aw')), 'reserved compact mode rejected');
  ok(throws(() => CV.decodePoints('~Aw')), 'reserved compact mode rejected (CV)');
  ok(throws(() => G.decodePoints('~!!!')), 'invalid compact base64url rejected');
  // 无损往返 + 双模块编码一致性（随机点、平滑点、闭环点）
  let fuzzSeed = 987654321;
  function frand() { fuzzSeed = (Math.imul(fuzzSeed, 1664525) + 1013904223) >>> 0; return fuzzSeed / 4294967296; }
  for (let t = 0; t < 240; t++) {
    const n = 1 + Math.floor(frand() * 128);
    const mode = t % 3;
    const pts = [];
    let fx = Math.floor(frand() * 1024), fy = Math.floor(frand() * 1024);
    for (let j = 0; j < n; j++) {
      if (mode === 0) {
        fx = Math.floor(frand() * 1024);
        fy = Math.floor(frand() * 1024);
      } else if (mode === 1) {
        fx = Math.max(0, Math.min(1023, fx + Math.floor(frand() * 41) - 20));
        fy = Math.max(0, Math.min(1023, fy + Math.floor(frand() * 41) - 20));
      } else {
        const a = frand() * Math.PI * 2;
        fx = Math.max(0, Math.min(1023, Math.round(512 + 400 * Math.cos(a))));
        fy = Math.max(0, Math.min(1023, Math.round(512 + 400 * Math.sin(a))));
      }
      pts.push([fx, fy]);
    }
    const genc = G.encodePoints(pts);
    const cenc = CV.encodePoints(pts);
    ok(genc === cenc, 'G/CV encode identical #' + t);
    eq(G.decodePoints(genc), pts, 'G compact roundtrip #' + t);
    eq(CV.decodePoints(genc), pts, 'CV compact roundtrip #' + t);
  }
  const valid = G.validateDrawing(TINY_DRAWING);
  ok(valid.ok, 'valid drawing accepted');
  eq(valid.drawing, TINY_DRAWING, 'valid drawing normalized');
  eq(G.validateDrawing({ v: 1, strokes: [{ c: 12, w: 3, p: G.encodePoints([[0, 0], [5, 5]]) }] }).ok, true, 'eraser c12 w3 valid');
  eq(G.validateDrawing({ v: 1, strokes: [{ c: 11, w: 0, p: G.encodePoints([[0, 0], [5, 5]]) }] }).ok, true, 'brown c11 w0 valid');
  ok(!G.validateDrawing(null).ok, 'null drawing rejected');
  ok(!G.validateDrawing({ v: 2, strokes: TINY_DRAWING.strokes }).ok, 'v!=1 rejected');
  ok(!G.validateDrawing({ v: 1, strokes: TINY_DRAWING.strokes, extra: 1 }).ok, 'extra drawing key rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [] }).ok, 'empty strokes rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 13, w: 1, p: G.encodePoints([[0, 0], [1, 1]]) }] }).ok, 'color 13 rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 4, p: G.encodePoints([[0, 0], [1, 1]]) }] }).ok, 'width 4 rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: G.encodePoints([[0, 0], [1, 1]]), t: 1 }] }).ok, 'extra stroke key rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: 'not-valid-!!!' }] }).ok, 'bad p rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: '' }] }).ok, 'empty p rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: G.encodePoints([[1, 1]]) }] }).ok, 'single point stroke rejected');
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: G.encodePoints([[1, 1], [1, 1], [1, 1]]) }] }).ok, 'duplicate-only stroke rejected');
  const pts129 = [];
  for (let i = 0; i < 129; i++) pts129.push([i * 7, i * 5]);
  ok(!G.validateDrawing({ v: 1, strokes: [{ c: 0, w: 1, p: G.encodePoints(pts129) }] }).ok, '>128 points stroke rejected');
  const strokes161 = [];
  for (let i = 0; i < 161; i++) strokes161.push({ c: 0, w: 1, p: G.encodePoints([[i, 0], [i + 1, 1]]) });
  ok(!G.validateDrawing({ v: 1, strokes: strokes161 }).ok, '>160 strokes rejected');
  const strokesOver = [];
  for (let i = 0; i < 9; i++) {
    const ps = [];
    for (let j = 0; j < 128; j++) ps.push([j * 5, i * 10 + (j % 2)]);
    strokesOver.push({ c: 0, w: 1, p: G.encodePoints(ps) });
  }
  ok(!G.validateDrawing({ v: 1, strokes: strokesOver }).ok, '>1000 total points rejected');
  // exportDrawing：复杂画作超 1000 点时公平分配预算，不整笔丢弃早期笔画
  const dense = [];
  for (let si = 0; si < 30; si++) {
    const ps = [];
    for (let j = 0; j < 100; j++) ps.push([(si * 33 + j * 9) % 1024, Math.round(512 + 60 * Math.sin(j * 0.7 + si))]);
    dense.push({ c: si % 12, w: si % 4, points: ps });
  }
  const exported = CV.exportDrawing(dense);
  ok(!!exported, 'exportDrawing complex drawing returns drawing');
  const exportedV = G.validateDrawing(exported);
  ok(exportedV.ok, 'exported complex drawing passes validateDrawing');
  eq(exported.strokes.length, 30, 'exportDrawing keeps all strokes under 1000-point budget');
  let exportedTotal = 0;
  let minStroke = Infinity;
  for (let si = 0; si < exported.strokes.length; si++) {
    const sp = G.decodePoints(exported.strokes[si].p);
    exportedTotal += sp.length;
    if (sp.length < minStroke) minStroke = sp.length;
    ok(exported.strokes[si].c === dense[si].c && exported.strokes[si].w === dense[si].w, 'exportDrawing preserves stroke style ' + si);
  }
  ok(exportedTotal <= 1000, 'exportDrawing total points <= 1000');
  ok(minStroke >= 2, 'exportDrawing every stroke keeps at least 2 points');
  ok(exported.strokes.some(s => s.p.charAt(0) === '~'), 'exportDrawing uses compact encoding for dense strokes');
  // 超过 80 笔但总点数未超限时也应全部保留
  const manyStrokes = [];
  for (let si = 0; si < 100; si++) manyStrokes.push({ c: 0, w: 1, points: [[si * 10, 0], [si * 10 + 5, 5]] });
  const exportedMany = CV.exportDrawing(manyStrokes);
  ok(!!exportedMany && exportedMany.strokes.length === 100, 'exportDrawing keeps 100 short strokes');
  ok(G.validateDrawing(exportedMany).ok, 'exported 100 strokes passes validateDrawing');
  // 引擎提交校验
  const S = newGame(3, { timed: false, wordMode: 'free' });
  const bad = doAct(S, 0, 'submit', { kind: 'prompt', text: '   ' });
  ok(!bad.accepted && bad.reason === 'text-invalid', 'submit empty text rejected');
  ok(S.albums[0].pages[0] == null, 'rejected text leaves page empty');
  const badKind = doAct(S, 0, 'submit', { kind: 'guess', text: '猫' });
  ok(!badKind.accepted && badKind.reason === 'invalid-kind', 'wrong kind rejected');
  submitAll(S, 100);
  const drawBad = doAct(S, 0, 'submit', { kind: 'draw', drawing: { v: 1, strokes: [] } });
  ok(!drawBad.accepted && drawBad.reason === 'drawing-invalid', 'invalid drawing rejected');
  ok(S.albums[G.pageFor(S, 0, S.step).albumIndex].pages[S.step] == null, 'rejected drawing leaves page empty');
  const drawOk = doAct(S, 0, 'submit', { kind: 'draw', drawing: TINY_DRAWING });
  ok(drawOk.accepted, 'valid drawing accepted');
}

/* ============================================================
   6. 传本映射
   ============================================================ */
section('6. 传本映射');
{
  const S = newGame(4, { wordMode: 'free', timed: false });
  S.order = [0, 2, 5, 7];
  S.names = { 0: 'A', 2: 'B', 5: 'C', 7: 'D' };
  S.albums = S.order.map(o => ({ owner: o, pages: new Array(4).fill(null) }));
  const N = 4;
  const seenPairs = new Set();
  const authorCounts = {};
  for (let seat of S.order) {
    for (let step = 0; step < N; step++) {
      const pf = G.pageFor(S, seat, step);
      ok(!!pf, 'pageFor valid ' + seat + '/' + step);
      eq(pf.pageIndex, step, 'pageIndex=step');
      eq(pf.kind, step === 0 ? 'prompt' : (step % 2 === 1 ? 'draw' : 'guess'), 'kind at step ' + step);
      eq(G.authorOf(S, pf.albumIndex, step), seat, 'pageFor/authorOf inverse ' + seat + '/' + step);
      eq(pf.ownerSeat, S.order[pf.albumIndex], 'ownerSeat');
      const key = pf.albumIndex + ':' + step;
      ok(!seenPairs.has(key), 'unique page slot ' + key);
      seenPairs.add(key);
      authorCounts[seat] = (authorCounts[seat] || 0) + 1;
      eq(G.pageKind(step), pf.kind, 'pageKind matches');
    }
  }
  eq(seenPairs.size, N * N, 'covers all N*N slots');
  eq(authorCounts, { 0: 4, 2: 4, 5: 4, 7: 4 }, 'each seat fills N pages');
  // 传本方向：album0 owner order[0]=0, step1 author order[1]=2
  eq(G.authorOf(S, 0, 0), 0, 'album0 page0 author owner');
  eq(G.authorOf(S, 0, 1), 2, 'album0 page1 next seat');
  eq(G.authorOf(S, 0, 2), 5, 'album0 page2 next');
  eq(G.authorOf(S, 3, 1), 0, 'wrap around author');
  eq(G.pageFor(S, 0, 1).albumIndex, 3, 'seat0 step1 gets album3');
  const pf1 = G.pageFor(S, 2, 1);
  S.albums[pf1.albumIndex].pages[0] = { author: pf1.ownerSeat, missing: false, text: '封面' };
  eq(G.prevPage(S, pf1), { author: pf1.ownerSeat, missing: false, text: '封面' }, 'prevPage k=1 -> page0');
  const pf2 = G.pageFor(S, 2, 2);
  eq(G.prevPage(S, pf2), null, 'prevPage null when empty');
  eq(G.prevPage(S, { pageIndex: 0, albumIndex: 0 }), null, 'prevPage page0 -> null');
  eq(G.lastGuessPageIndex(S), 2, 'lastGuess N=4 -> 2');
  eq(G.lastGuessPageIndex(newGame(3)), 2, 'lastGuess N=3 -> 2');
  eq(G.lastGuessPageIndex(newGame(5)), 4, 'lastGuess N=5 -> 4');
  eq(G.lastGuessPageIndex(newGame(6)), 4, 'lastGuess N=6 -> 4');
  eq(G.pageCount(S), 4, 'pageCount N');
}

/* ============================================================
   7. PROMPT / TASK 流程
   ============================================================ */
section('7. PROMPT / TASK 流程');
{
  const S = newGame(3, { timed: true, wordMode: 'cards', now: 1000 });
  const seq0 = S.stageSeq;
  const r0 = doAct(S, 0, 'submit', { kind: 'prompt', text: '  骑\n着恐龙  ' }, 1100);
  ok(r0.accepted, 'seat0 prompt accepted');
  eq(S.albums[0].pages[0].text, '骑着恐龙', 'page0 normalized text');
  eq(S.albums[0].pages[0].author, 0, 'page0 author');
  eq(S.albums[0].pages[0].missing, false, 'page0 missing false');
  eq(S.phase, 'PROMPT', 'not all submitted stays PROMPT');
  // 重复提交
  const dup = doAct(S, 0, 'submit', { kind: 'prompt', text: '改一下' }, 1200);
  ok(!dup.accepted && dup.reason === 'already-submitted', 'duplicate submit rejected');
  eq(S.albums[0].pages[0].text, '骑着恐龙', 'original page unchanged after dup');
  // 错误 kind/非本人/过期
  const wrongKind = doAct(S, 1, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 1200);
  ok(!wrongKind.accepted && wrongKind.reason === 'invalid-kind', 'wrong kind rejected at PROMPT');
  const outsider = G.applyAct(S, G.makeAct(9, 'submit', { kind: 'prompt', text: 'x' }, 1200, S.stageSeq), { now: 1200 });
  ok(!outsider.accepted && outsider.reason === 'NOT_ACTIVE', 'invalid seat rejected');
  const stale = G.applyAct(S, G.makeAct(1, 'submit', { kind: 'prompt', text: 'x' }, 1200, S.stageSeq - 1), { now: 1200 });
  ok(!stale.accepted && stale.reason === 'STALE_STAGE', 'stale stageSeq rejected');
  ok(S.albums[1].pages[0] == null, 'stale act did not write');
  // 错位提前推进被拒：只有 1 人交，hostAdvance 不推进
  G.hostAdvance(S, { now: 5000 });
  eq(S.phase, 'PROMPT', 'partial submit does not advance');
  // 未过限时+宽限不推进（仅 1 人交）
  G.hostAdvance(S, { now: S.deadline + G.GRACE_MS - 1 });
  eq(S.phase, 'PROMPT', 'no timeout before deadline+grace');
  // 全员提交立即推进
  const r1 = doAct(S, 1, 'submit', { kind: 'prompt', text: '猫' }, 1300);
  ok(r1.accepted, 'seat1 submit');
  eq(S.phase, 'PROMPT', 'still waiting seat2');
  const r2 = doAct(S, 2, 'submit', { kind: 'prompt', text: '狗' }, 1400);
  ok(r2.accepted, 'seat2 submit advances');
  eq(S.phase, 'TASK', 'all submitted enters TASK');
  eq(S.step, 1, 'step 1');
  eq(S.stageSeq, seq0 + 1, 'stageSeq +1');
  eq(G.pageKind(S.step), 'draw', 'step1 draw');
  eq(S.deadline, 1400 + 90000, 'draw step deadline reset now+90000');
  eq(S.hostNow, 1400, 'hostNow updated');
  // 本步页位：seat0 gets album2 page1
  const pf0 = G.pageFor(S, 0, 1);
  eq(pf0.albumIndex, 2, 'seat0 draws album2');
  ok(S.albums[0].pages[1] == null, 'seat0 own album page1 belongs to another seat');
  // 过期 submit
  const oldAct = G.makeAct(0, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 1500, seq0);
  const st = G.applyAct(S, oldAct, { now: 1500 });
  ok(!st.accepted && st.reason === 'STALE_STAGE', 'old stage submit rejected');
  // 画步提交
  const d0 = doAct(S, 0, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 1600);
  ok(d0.accepted, 'draw submit 0');
  eq(S.albums[2].pages[1].author, 0, 'draw page author seat0');
  eq(S.albums[2].pages[1].missing, false, 'draw missing false');
  doAct(S, 1, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 1601);
  doAct(S, 2, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 1602);
  eq(S.phase, 'TASK', 'after step1 still TASK');
  eq(S.step, 2, 'step 2');
  eq(G.pageKind(S.step), 'guess', 'step2 guess');
  eq(S.deadline, null, 'guess step deadline null even timed');
  const seqGuess = S.stageSeq;
  // 猜词步无限时，即使时间很大也不超时
  doAct(S, 0, 'submit', { kind: 'guess', text: '猜0' }, 1700);
  G.hostAdvance(S, { now: 999999999 });
  eq(S.phase, 'TASK', 'guess step no timeout');
  eq(S.step, 2, 'still step2');
  doAct(S, 1, 'submit', { kind: 'guess', text: '猜1' }, 1701);
  eq(S.phase, 'TASK', 'partial guess stays');
  doAct(S, 2, 'submit', { kind: 'guess', text: '猜2' }, 1702);
  eq(S.phase, 'REVEAL', 'last step enters REVEAL');
  ok(!('album' in S), 'REVEAL has no global album');
  eq(S.deadline, null, 'REVEAL deadline null');
  eq(S.stageSeq, seqGuess + 1, 'stageSeq +1 into REVEAL');
  ok(!('revealSeen' in S), 'REVEAL has no shared revealSeen');
  ok(!('result' in S), 'REVEAL has no stored result');
  ok(!('localPage' in S), 'REVEAL page not stored in state');
  // 猜词步提交不合法 kind
  const S2 = newGame(3, { timed: true, wordMode: 'free' });
  submitAll(S2, 100);
  doAct(S2, 0, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 200);
  doAct(S2, 1, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 201);
  doAct(S2, 2, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 202);
  const wrongGuessKind = doAct(S2, 0, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 203);
  ok(!wrongGuessKind.accepted && wrongGuessKind.reason === 'invalid-kind', 'wrong kind at guess rejected');
  const badGuessText = doAct(S2, 0, 'submit', { kind: 'guess', text: '' }, 204);
  ok(!badGuessText.accepted && badGuessText.reason === 'text-invalid', 'empty guess rejected');
}
{
  // 超时托管
  const S = newGame(3, { timed: true, wordMode: 'cards', now: 0 });
  doAct(S, 0, 'submit', { kind: 'prompt', text: '只交一个' }, 10);
  G.hostAdvance(S, { now: S.deadline + G.GRACE_MS - 1 });
  eq(S.phase, 'PROMPT', 'timeout not yet at grace-1');
  G.hostAdvance(S, { now: S.deadline + G.GRACE_MS });
  eq(S.phase, 'TASK', 'timeout advances at deadline+grace');
  eq(S.step, 1, 'timeout advances step1');
  eq(S.stageSeq, 2, 'stageSeq +1 on timeout advance');
  eq(S.deadline, S.deadline, 'new deadline set');
  eq(S.deadline, S.hostNow + 90000, 'next deadline from now');
  // 缺失页位于各座位本子 page0
  const p1 = G.pageFor(S, 1, 0);
  const p2 = G.pageFor(S, 2, 0);
  const mp1 = S.albums[p1.albumIndex].pages[0];
  const mp2 = S.albums[p2.albumIndex].pages[0];
  eq(mp1, { author: 1, missing: true, text: null }, 'missing prompt page for seat1');
  eq(mp2, { author: 2, missing: true, text: null }, 'missing prompt page for seat2');
  eq(S.albums[0].pages[0].text, '只交一个', 'submitted prompt preserved');
  // 画步超时
  const tDraw = S.hostNow + 5;
  doAct(S, 0, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, tDraw);
  G.hostAdvance(S, { now: S.deadline + G.GRACE_MS - 1 });
  eq(S.step, 1, 'draw timeout not before grace');
  G.hostAdvance(S, { now: S.deadline + G.GRACE_MS });
  eq(S.step, 2, 'draw timeout advances to guess step');
  const pf1 = G.pageFor(S, 1, 1);
  eq(S.albums[pf1.albumIndex].pages[1], { author: 1, missing: true, drawing: null }, 'missing draw page shape');
  // 猜词步没有 deadline，即使 timed=true 也不会超时
  eq(S.deadline, null, 'guess step deadline null');
  // 超时边界与多个待处理 acts 同时到达：先应用全部当前阶段 acts，再统一补缺失页推进
  const RX = newGame(3, { timed: true, wordMode: 'cards', now: 0 });
  G.submitAct(RX, 0, 'submit', { kind: 'prompt', text: '甲' }, 10);
  G.submitAct(RX, 1, 'submit', { kind: 'prompt', text: '乙' }, 11);
  G.hostTick(RX, { bank: W, rng: makeRng(4), now: RX.deadline + G.GRACE_MS });
  eq(RX.phase, 'TASK', 'timeout tick applies queued acts and advances');
  const rxP0 = G.pageFor(RX, 0, 0);
  const rxP1 = G.pageFor(RX, 1, 0);
  const rxP2 = G.pageFor(RX, 2, 0);
  eq(RX.albums[rxP0.albumIndex].pages[0].text, '甲', 'queued seat0 act preserved on timeout tick');
  eq(RX.albums[rxP1.albumIndex].pages[0].text, '乙', 'queued seat1 act preserved on timeout tick');
  eq(RX.albums[rxP2.albumIndex].pages[0], { author: 2, missing: true, text: null }, 'unsubmitted seat gets missing page on timeout tick');
  doAct(S, 0, 'submit', { kind: 'guess', text: 'x' }, tDraw + 100);
  G.hostAdvance(S, { now: 999999999999 });
  eq(S.step, 2, 'guess timeout never fires');
  eq(S.phase, 'TASK', 'still TASK guess');
  // 剩余提交进入 REVEAL
  doAct(S, 1, 'submit', { kind: 'guess', text: 'y' }, tDraw + 101);
  doAct(S, 2, 'submit', { kind: 'guess', text: 'z' }, tDraw + 102);
  eq(S.phase, 'REVEAL', 'timed game reaches REVEAL');
  eq(S.deadline, null, 'REVEAL no deadline');
}
{
  // 无限模式
  const S = newGame(3, { timed: false, wordMode: 'free' });
  doAct(S, 0, 'submit', { kind: 'prompt', text: '甲' });
  doAct(S, 1, 'submit', { kind: 'prompt', text: '乙' });
  G.hostAdvance(S, { now: Date.now() + 99999999 });
  eq(S.phase, 'PROMPT', 'untimed waits for all');
  eq(S.deadline, null, 'untimed deadline null throughout');
  doAct(S, 2, 'submit', { kind: 'prompt', text: '丙' });
  eq(S.phase, 'TASK', 'untimed all submit advances');
  eq(S.deadline, null, 'untimed draw no deadline');
}

/* ============================================================
   8. 独立翻看（本地）与本地结算
   ============================================================ */
section('8. 独立翻看（本地）与本地结算');
{
  const S = newGame(3, { timed: false, wordMode: 'free' });
  for (let st = 0; st < 3; st++) submitAll(S, 100 + st * 10);
  eq(S.phase, 'REVEAL', 'reached REVEAL');
  const seq = S.stageSeq;
  eq(G.revealOrder(S, 0), [0, 1, 2], 'revealOrder seat0 starts own album');
  eq(G.revealOrder(S, 1), [1, 2, 0], 'revealOrder seat1 cyclic');
  eq(G.revealOrder(S, 2), [2, 0, 1], 'revealOrder seat2 cyclic');
  ok(typeof G.revealProgressOf === 'undefined' && typeof G.revealCurrentAlbum === 'undefined', 'shared reveal progress helpers removed');
  ok(typeof G.seenSeats === 'undefined' && typeof G.unseenSeats === 'undefined' && typeof G.allSeen === 'undefined', 'shared seen helpers removed');
  ok(!('revealSeen' in S), 'no shared revealSeen field');
  ok(!('result' in S), 'no stored shared result');
  // 旧逐步翻看动作 / 房主翻本操作全部移除
  const seenReveal = doAct(S, 1, 'seen', { album: 1 });
  ok(!seenReveal.accepted && seenReveal.reason === 'INVALID_ACT', 'seen act removed in REVEAL');
  const qSeen = G.submitAct(S, 1, 'seen', { album: 1 }, 500);
  ok(!qSeen.ok && qSeen.error === 'INVALID_ACT', 'submitAct seen removed');
  const qReroll = G.submitAct(S, 1, 'rerollWords', {}, 501);
  ok(!qReroll.ok && qReroll.error === 'INVALID_ACT', 'submitAct rerollWords removed');
  const oldStamp = G.hostControl(S, 'stampAlbum', { seat: 0 });
  ok(!oldStamp.accepted && oldStamp.reason === 'INVALID_ACT', 'stampAlbum removed');
  const oldNext = G.hostControl(S, 'nextAlbum', { seat: 0 });
  ok(!oldNext.accepted && oldNext.reason === 'INVALID_ACT', 'nextAlbum removed');
  const nh = G.hostControl(S, 'endGame', { seat: 1 });
  ok(!nh.accepted && nh.reason === 'NOT_HOST', 'non-host endGame rejected');
  // 没有任何共享翻看进度：hostAdvance / hostTick 长时间后仍停留 REVEAL，stageSeq 不变
  G.hostAdvance(S, { now: 999999 });
  eq(S.phase, 'REVEAL', 'hostAdvance keeps REVEAL');
  eq(S.stageSeq, seq, 'stageSeq unchanged during REVEAL');
  eq(S.deadline, null, 'REVEAL deadline null');
  eq(G.hostTick(S, { now: 999999 }), false, 'hostTick no-op in REVEAL');
  eq(S.phase, 'REVEAL', 'still REVEAL after hostTick');
  // 平级 submit 在 REVEAL 被拒；过期 submit 仍报 STALE_STAGE
  const wrongPhase = doAct(S, 0, 'submit', { kind: 'guess', text: 'x' }, 600);
  ok(!wrongPhase.accepted && wrongPhase.reason === 'WRONG_PHASE', 'submit in REVEAL rejected');
  const staleSubmit = G.applyAct(S, G.makeAct(1, 'submit', { kind: 'guess', text: 'x' }, 999, S.stageSeq - 1), { now: 999 });
  ok(!staleSubmit.accepted && staleSubmit.reason === 'STALE_STAGE', 'stale submit in REVEAL rejected');
  // 结算完全由本地从 albums 计算，不在共享状态落盘
  const info = G.resultInfo(S);
  ok(info && typeof info === 'object', 'local resultInfo computed in REVEAL');
  eq(info.totalAlbums, 3, 'local result totalAlbums');
  ok([0, 1, 2].every(x => info.scores[String(x)] !== undefined), 'local result scores all seats');
  eq(info.headline, '一本都没传到', 'local result headline from submitted answers');
  ok(!('result' in S), 'resultInfo does not mutate state');
  eq(S.phase, 'REVEAL', 'computing local result keeps REVEAL');
  // 旧 RESULT 状态仍可读（兼容）：正常流程不再自动进入
  const Leg = G.clone(S);
  Leg.phase = 'RESULT';
  Leg.result = G.clone(info);
  G.hostAdvance(Leg, { now: 999999 });
  eq(Leg.phase, 'RESULT', 'hostAdvance stays RESULT');
  const subResult = doAct(Leg, 0, 'submit', { kind: 'guess', text: 'x' }, 500);
  ok(!subResult.accepted && subResult.reason === 'GAME_OVER', 'submit in RESULT rejected');
  // endGame 任意对局阶段（含 REVEAL）
  for (const phase of ['PROMPT', 'TASK', 'REVEAL', 'RESULT']) {
    const T = newGame(3, { timed: true, wordMode: 'free', now: 10 });
    T.phase = phase;
    T.wordMode = 'free'; T.timed = false;
    if (phase === 'TASK') T.step = 1;
    const eg = G.hostControl(T, 'endGame', { seat: 0 });
    ok(eg.accepted, 'endGame accepted in ' + phase);
    eq(eg.state.phase, 'waiting', 'endGame -> waiting from ' + phase);
    eq(eg.state.gameNo, 1, 'endGame keeps gameNo');
    eq(eg.state.pending, { wordMode: 'free', timed: false }, 'endGame keeps pending settings');
  }
  const egNonHost = G.hostControl(newGame(3), 'endGame', { seat: 2 });
  ok(!egNonHost.accepted && egNonHost.reason === 'NOT_HOST', 'endGame non-host rejected');
}

/* ============================================================
   9. 归一化与严格匹配
   ============================================================ */
section('9. 归一化与严格匹配');
eq(G.normalizeKey('  骑 着 恐 龙！ '), '骑着恐龙', 'strip whitespace/punct');
eq(G.normalizeKey('ＡＢＣ　１２３'), 'abc123', 'NFKC fullwidth + lower');
eq(G.normalizeKey('Hello, World!'), 'helloworld', 'english lower/punct');
eq(G.normalizeKey('🐱🚀'), '', 'emoji symbols stripped -> empty');
eq(G.normalizeKey(null), '', 'non-string null -> empty');
eq(G.normalizeKey(123), '', 'non-string number -> empty');
eq(G.normalizeKey('「猫」'), '猫', 'quotes stripped');
eq(G.normalizeKey('骑-着_恐.龙'), '骑着恐龙', 'symbols stripped');
ok(G.sameKey('猫咪！', ' 猫 咪 '), 'sameKey normalized equal');
ok(!G.sameKey('猫咪', '小猫'), 'not contains match');
ok(!G.sameKey('猫咪', '猫'), 'not substring match');
ok(!G.sameKey('猫咪', '毛咪'), 'typo/similar not match');
ok(!G.sameKey('猫咪', '猫米'), 'homophone not match');
ok(!G.sameKey('猫咪', 'maomi'), 'pinyin not match');
ok(!G.sameKey('猫', '貓'), 'traditional vs simplified not match');
ok(!G.sameKey('', ''), 'empty never matches');
ok(!G.sameKey('！', '。'), 'punct-only never matches');
ok(!G.sameKey(null, null), 'non-string never matches');

/* ============================================================
   10. 自动计分 scoreAlbum
   ============================================================ */
section('10. 自动计分 scoreAlbum');
{
  // 场景 A：N=5，page2 命中，page4 跑偏
  const S = makeScoringState();
  setAlbumTexts(S, 0, ['猫', null, '猫', null, '狗'], { 1: true, 3: true });
  const d = G.scoreAlbum(S, 0);
  eq(d.outcome, 'offtrack', 'A outcome offtrack');
  eq(d.lastGuess, { page: 4, seat: 4, text: '狗', missing: false, matchOriginal: false }, 'A lastGuess');
  eq(d.guesses.length, 2, 'A 2 guess pages');
  eq(d.guesses[0], {
    page: 2, seat: 2, text: '猫', missing: false, sourceText: '猫', originalText: '猫',
    matchSource: true, matchOriginal: true, point: 1,
  }, 'A guess page2 record');
  eq(d.guesses[1], {
    page: 4, seat: 4, text: '狗', missing: false, sourceText: '猫', originalText: '猫',
    matchSource: false, matchOriginal: false, point: 0,
  }, 'A guess page4 record');
  eq(d.draws, [
    { page: 1, seat: 1, nextGuessPage: 2, missing: false, credited: true },
    { page: 3, seat: 3, nextGuessPage: 4, missing: false, credited: false },
  ], 'A draws records');
  eq(d.owner, { seat: 0, credited: false }, 'A owner no credit');
  eq(d.scores, { 0: 0, 1: 1, 2: 1, 3: 0, 4: 0 }, 'A scores');
  eq(d.drawCredits, { 0: 0, 1: 1, 2: 0, 3: 0, 4: 0 }, 'A drawCredits');
  eq(d.mvp, [1], 'A mvp [1]');

  // 场景 B：half —— page2 跑偏，page4 接住上一棒
  const B = makeScoringState();
  setAlbumTexts(B, 0, ['猫', null, '狗', null, '狗'], { 1: true, 3: true });
  const db = G.scoreAlbum(B, 0);
  eq(db.outcome, 'half', 'B outcome half');
  eq(db.lastGuess.matchOriginal, false, 'B lastGuess not original');
  eq(db.guesses[0].matchSource, false, 'B guess2 drift');
  eq(db.guesses[0].point, 0, 'B guess2 no point');
  eq(db.guesses[1].matchSource, true, 'B guess4 matches source');
  eq(db.guesses[1].matchOriginal, false, 'B guess4 not original');
  eq(db.guesses[1].point, 1, 'B guess4 +1');
  eq(db.draws[0].credited, false, 'B draw1 not credited');
  eq(db.draws[1].credited, true, 'B draw3 credited');
  eq(db.scores, { 0: 0, 1: 0, 2: 0, 3: 1, 4: 1 }, 'B scores');
  eq(db.drawCredits, { 0: 0, 1: 0, 2: 0, 3: 1, 4: 0 }, 'B drawCredits');
  eq(db.mvp, [3], 'B mvp 3');

  // 场景 C：success 且只命中原题
  const C = makeScoringState();
  setAlbumTexts(C, 0, ['猫', null, '狗', null, '猫'], { 1: true, 3: true });
  const dc = G.scoreAlbum(C, 0);
  eq(dc.outcome, 'success', 'C outcome success');
  eq(dc.lastGuess.matchOriginal, true, 'C last matches original');
  eq(dc.guesses[1].matchSource, false, 'C last not source');
  eq(dc.guesses[1].point, 1, 'C last guess +1 for matching original');
  eq(dc.draws[1].credited, false, 'C draw3 not credited (only original)');
  eq(dc.owner, { seat: 0, credited: true }, 'C owner credited');
  eq(dc.scores, { 0: 1, 1: 0, 2: 0, 3: 0, 4: 1 }, 'C scores');
  eq(dc.mvp, [], 'C no mvp');

  // 场景 D：全部命中，draw tie + owner
  const D = makeScoringState();
  setAlbumTexts(D, 0, ['猫', null, '猫', null, '猫'], { 1: true, 3: true });
  const dd = G.scoreAlbum(D, 0);
  eq(dd.outcome, 'success', 'D success');
  eq(dd.scores, { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }, 'D scores each 1');
  eq(dd.drawCredits, { 0: 0, 1: 1, 2: 0, 3: 1, 4: 0 }, 'D draw credits 1,3');
  eq(dd.mvp, [1, 3], 'D mvp ties [1,3] sorted');

  // 场景 E：缺失页
  const E = makeScoringState();
  setAlbumTexts(E, 0, [null, null, null, null, '猫'], { 1: false, 3: false });
  const de = G.scoreAlbum(E, 0);
  eq(de.outcome, 'offtrack', 'E missing original -> offtrack');
  eq(de.guesses.length, 2, 'E still 2 guess pages');
  ok(de.guesses[0].missing && de.guesses[0].point === 0, 'E missing guess page2 no point');
  ok(!de.guesses[1].missing && de.guesses[1].text === '猫' && de.guesses[1].point === 0, 'E page4 text no point without original/source');
  eq(de.draws.every(x => !x.credited), true, 'E missing draws no credit');
  eq(de.owner.credited, false, 'E owner no');
  eq(de.scores, { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, 'E all zero');
  eq(de.mvp, [], 'E mvp empty');

  // 场景 F：画页缺失但猜词命中来源
  const F = makeScoringState();
  setAlbumTexts(F, 0, ['猫', null, '猫', null, '猫'], { 1: false, 3: false });
  const df = G.scoreAlbum(F, 0);
  eq(df.outcome, 'success', 'F success');
  eq(df.guesses[0].point, 1, 'F guess2 +1');
  eq(df.guesses[1].point, 1, 'F guess4 +1');
  eq(df.draws[0].credited, false, 'F missing draw not credited');
  eq(df.draws[1].credited, false, 'F missing draw3 not credited');
  eq(df.owner.credited, true, 'F owner +1');
  eq(df.scores, { 0: 1, 1: 0, 2: 1, 3: 0, 4: 1 }, 'F scores');
  eq(df.mvp, [], 'F mvp empty');

  // 场景 G：N=3
  const S3 = newGame(3, { timed: false, wordMode: 'free' });
  S3.albums.forEach(a => { a.pages = new Array(3).fill(null); });
  S3.albums[0].pages[0] = textPage(0, '苹果');
  S3.albums[0].pages[1] = drawPage(1);
  S3.albums[0].pages[2] = textPage(2, '苹果！');
  const d3 = G.scoreAlbum(S3, 0);
  eq(d3.outcome, 'success', 'G N=3 success normalized');
  eq(d3.scores, { 0: 1, 1: 1, 2: 1 }, 'G N=3 scores all 1');
  eq(d3.mvp, [1], 'G N=3 mvp 1');
  eq(d3.owner.seat, 0, 'G owner seat 0');
  eq(d3.lastGuess.page, 2, 'G lastGuess page2');
  // 场景 H：N=3 猜错
  S3.albums[0].pages[2] = textPage(2, '香蕉');
  const dh = G.scoreAlbum(S3, 0);
  eq(dh.outcome, 'offtrack', 'H N=3 wrong -> offtrack');
  eq(dh.scores, { 0: 0, 1: 0, 2: 0 }, 'H all zero');
  // 场景 I：只命中原题不计画手（N=5）
  const I = makeScoringState();
  setAlbumTexts(I, 0, ['苹果', null, '香蕉', null, '苹果'], { 1: true, 3: true });
  const di = G.scoreAlbum(I, 0);
  eq(di.draws[1].credited, false, 'I draw3 not credited for original-only');
  eq(di.scores, { 0: 1, 1: 0, 2: 0, 3: 0, 4: 1 }, 'I scores guesser+owner');
  // 仅命中原题：page2=香蕉 and page4=苹果 -> page4 matchSource? source text page2=香蕉 so false. good
  // 空字符串归一化永不命中
  const J = makeScoringState();
  setAlbumTexts(J, 0, ['！', null, '！', null, '！'], { 1: true, 3: true });
  const dj = G.scoreAlbum(J, 0);
  eq(dj.outcome, 'offtrack', 'J punctuation-only keys never match');
  eq(dj.scores, { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, 'J all zero');
}

/* ============================================================
   11. 自动计分 / 奖项
   ============================================================ */
section('11. 自动计分 / 奖项');
{
  function scoreStateWith(pages) {
    const S = newGame(3, { timed: false, wordMode: 'free' });
    S.phase = 'REVEAL';
    S.albums[0].pages = pages;
    return S;
  }
  // success
  const S = scoreStateWith([
    { author: 0, missing: false, text: '苹果' },
    { author: 1, missing: false, drawing: TINY_DRAWING },
    { author: 2, missing: false, text: '苹果' },
  ]);
  const r = G.scoreAlbum(S, 0);
  eq(Object.keys(r).sort(), ['album', 'drawCredits', 'draws', 'guesses', 'lastGuess', 'mvp', 'outcome', 'owner', 'scores'], 'scoreAlbum result shape');
  eq(r.album, 0, 'score album index');
  eq(r.outcome, 'success', 'score outcome success');
  eq(r.lastGuess, { page: 2, seat: 2, text: '苹果', missing: false, matchOriginal: true }, 'score lastGuess');
  eq(r.mvp, [1], 'score mvp');
  eq(r.scores, { 0: 1, 1: 1, 2: 1 }, 'score success points');
  // wrong text
  const H = scoreStateWith([
    { author: 0, missing: false, text: '苹果' },
    { author: 1, missing: false, drawing: TINY_DRAWING },
    { author: 2, missing: false, text: '香蕉' },
  ]);
  eq(G.scoreAlbum(H, 0).outcome, 'offtrack', 'wrong text -> offtrack');
  // N=5 half
  const F = newGame(5, { timed: false, wordMode: 'free' });
  F.phase = 'REVEAL';
  F.albums[0].pages = [
    { author: 0, missing: false, text: '苹果' },
    { author: 1, missing: false, drawing: TINY_DRAWING },
    { author: 2, missing: false, text: '香蕉' },
    { author: 3, missing: false, drawing: TINY_DRAWING },
    { author: 4, missing: false, text: '香蕉' },
  ];
  const dh = G.scoreAlbum(F, 0);
  eq(dh.outcome, 'half', 'N=5 half outcome');
  eq(dh.mvp, [3], 'N=5 half mvp seat3');
  eq(dh.scores, { 0: 0, 1: 0, 2: 0, 3: 1, 4: 1 }, 'N=5 half scores');
  // 全场结果直接从所有本子汇总，不依赖落盘计分缓存
  const info = G.resultInfo(S);
  eq(info.totalAlbums, 3, 'resultInfo counts all albums');
  eq(info.successAlbums, 1, 'resultInfo success from scoreAlbum loop');
  eq(info.scores, { 0: 1, 1: 1, 2: 1 }, 'resultInfo scores from all albums');
}

/* ============================================================
   12. 全场结果
   ============================================================ */
section('12. 全场结果');
{
  function pages3(original, drawingAuthor, guess2, drawingAuthor3, guessAuthor3) {
    // N=3 only pages 0,1,2
    return [
      { author: 0, missing: false, text: original },
      { author: 1, missing: false, drawing: TINY_DRAWING },
      { author: 2, missing: false, text: guess2 },
    ];
  }
  // album0: owner0; page0 seat0 '猫'; page1 seat1 draw; page2 seat2 guess '猫' => success; scores 0:1,1:1,2:1; mvp1
  // album1: owner1; authors page0 seat1, page1 seat2, page2 seat0. original '狗'; guess '狗' => success; scores 0:1,1:1,2:1; mvp2
  // album2: owner2; authors page0 seat2, page1 seat0, page2 seat1. original '鸟'; guess '鱼' => offtrack; guesser seat1 0; draw seat0 0; owner2 0; all 0.
  const T = newGame(3, { timed: false, wordMode: 'free' });
  T.albums[0].pages = [
    { author: G.authorOf(T, 0, 0), missing: false, text: '猫' },
    { author: G.authorOf(T, 0, 1), missing: false, drawing: TINY_DRAWING },
    { author: G.authorOf(T, 0, 2), missing: false, text: '猫' },
  ];
  T.albums[1].pages = [
    { author: G.authorOf(T, 1, 0), missing: false, text: '狗' },
    { author: G.authorOf(T, 1, 1), missing: false, drawing: TINY_DRAWING },
    { author: G.authorOf(T, 1, 2), missing: false, text: '狗' },
  ];
  T.albums[2].pages = [
    { author: G.authorOf(T, 2, 0), missing: false, text: '鸟' },
    { author: G.authorOf(T, 2, 1), missing: false, drawing: TINY_DRAWING },
    { author: G.authorOf(T, 2, 2), missing: false, text: '鱼' },
  ];
  T.phase = 'REVEAL';
  const TR = G.resultInfo(T);
  eq(T.phase, 'REVEAL', 'result computed locally at REVEAL');
  ok(!('result' in T), 'no shared result stored for local summary');
  eq(TR.successAlbums, 2, 'successAlbums 2');
  eq(TR.totalAlbums, 3, 'totalAlbums 3');
  eq(TR.headline, '3 本传到了 2 本', 'headline 2 of 3');
  eq(TR.subline, '跑偏的才最好笑', 'subline');
  // 各本作者得分：
  // album0: page2 author order[2]=2 guess +1; draw page1 author order[1]=1 +1; owner0 +1 => 0:1,1:1,2:1; mvp[1]
  // album1: page2 author order[(1+2)%3]=0 guess +1; draw page1 author order[2]=2 +1; owner order[1]=1 +1 => 0:1,1:1,2:1; mvp[2]
  // album2: guess page2 author order[(2+2)%3]=1 text鱼 vs source page0鸟 no; draw page1 author order[0]=0 no; owner2 no => all0; mvp[]
  eq(TR.scores, { 0: 2, 1: 2, 2: 2 }, 'result cumulative scores');
  eq(TR.ranking, [{ seat: 0, score: 2 }, { seat: 1, score: 2 }, { seat: 2, score: 2 }], 'ranking ties seat asc');
  eq(TR.mvpWinners, [0, 1, 2], 'mvpWinners all tie');
  const sum = G.sumAlbumScores(T);
  eq(sum.guess, { 0: 1, 1: 0, 2: 1 }, 'sum guess breakdown');
  eq(sum.draw, { 0: 0, 1: 1, 2: 1 }, 'sum draw breakdown');
  eq(sum.owner, { 0: 1, 1: 1, 2: 0 }, 'sum owner breakdown');
  eq(sum.scores, TR.scores, 'sum total matches result');
  eq(sum.successAlbums, 2, 'sum successAlbums');
  // 全都传到 / 一本没传到
  const ALL = newGame(3, { timed: false, wordMode: 'free' });
  ALL.albums.forEach(function (a, j) {
    const orig = ALL.order[j] + '题';
    a.pages = [
      { author: G.authorOf(ALL, j, 0), missing: false, text: orig },
      { author: G.authorOf(ALL, j, 1), missing: false, drawing: TINY_DRAWING },
      { author: G.authorOf(ALL, j, 2), missing: false, text: orig },
    ];
  });
  const ALLR = G.resultInfo(ALL);
  eq(ALLR.headline, '全都传到了', 'all success headline');
  eq(ALLR.subline, '你们是不是会读心', 'all success subline');
  eq(ALLR.successAlbums, 3, 'all success count');
  const NONE = newGame(3, { timed: false, wordMode: 'free' });
  NONE.albums.forEach(function (a, j) {
    a.pages = [
      { author: G.authorOf(NONE, j, 0), missing: false, text: '题' + j },
      { author: G.authorOf(NONE, j, 1), missing: false, drawing: TINY_DRAWING },
      { author: G.authorOf(NONE, j, 2), missing: false, text: '错' + j },
    ];
  });
  const NONER = G.resultInfo(NONE);
  eq(NONER.headline, '一本都没传到', 'none success headline');
  eq(NONER.successAlbums, 0, 'none success count');
  eq(NONER.mvpWinners, [], 'none all zero -> mvpWinners empty');
  // 全 0 结果
  const ZERO = { order: [0, 1, 2], names: { 0: 'A', 1: 'B', 2: 'C' } };
  const zr = G.resultInfo(ZERO);
  eq(zr.mvpWinners, [], 'zero result mvpWinners empty');
  eq(zr.headline, '一本都没传到', 'zero result headline');
}

/* ============================================================
   13. 离席
   ============================================================ */
section('13. 离席');
{
  // PROMPT 阶段离席，剩余全员提交后立即推进并为离席者补缺失页
  const S = newGame(4, { timed: false, wordMode: 'free' });
  doAct(S, 2, 'submit', { kind: 'prompt', text: '二' }, 10);
  doAct(S, 3, 'submit', { kind: 'prompt', text: '三' }, 11);
  doAct(S, 0, 'submit', { kind: 'prompt', text: '一' }, 12);
  eq(S.phase, 'PROMPT', 'before seat1 departure still PROMPT');
  const r = G.markDeparted(S, 1, { now: 20 });
  eq(r, S, 'markDeparted returns state');
  eq(S.departed, [1], 'departed records seat1');
  eq(G.activeSeats(S), [0, 2, 3], 'activeSeats excludes departed');
  // 剩余全员已提交 -> 立即推进 step1，并为 seat1 补缺失页
  eq(S.phase, 'TASK', 'departure with rest done advances');
  eq(S.step, 1, 'advanced step 1');
  const pf1 = G.pageFor(S, 1, 0);
  eq(S.albums[pf1.albumIndex].pages[0], { author: 1, missing: true, text: null }, 'departed prompt page filled missing');
  // 已提交页保留
  eq(S.albums[0].pages[0].text, '一', 'submitted pages preserved');
  // 当前步全员判定忽略离席者：三人在座全部提交画步后推进
  for (const seat of [0, 2, 3]) {
    const p = doAct(S, seat, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 30 + seat);
    ok(p.accepted, 'active seat ' + seat + ' submits after departure');
  }
  eq(S.step, 2, 'advance despite departed');
  eq(G.pendingSeats(S, 2).length, 3, 'pending only active seats');
  // 离席者缺页在推进时补齐
  const pfDep = G.pageFor(S, 1, 1);
  eq(S.albums[pfDep.albumIndex].pages[1], { author: 1, missing: true, drawing: null }, 'departed draw page filled missing on advance');

  // 离席清理 acts；REVEAL 不再维护共享翻看进度、不会自动进入 RESULT
  const Rmid = newGame(3, { timed: false, wordMode: 'free' });
  for (let st = 0; st < 3; st++) submitAll(Rmid, 100 + st * 10);
  eq(Rmid.phase, 'REVEAL', 'Rmid in REVEAL');
  Rmid.acts['1'] = G.makeAct(1, 'submit', { kind: 'guess', text: 'x' }, 500, Rmid.stageSeq);
  const seqRmid = Rmid.stageSeq;
  const Rmid2 = G.markDeparted(Rmid, 1, { now: 600 });
  eq(Rmid2, Rmid, 'same state');
  eq(Rmid.phase, 'REVEAL', 'still REVEAL active 2');
  ok(!Rmid.acts['1'], 'departed act removed');
  ok(!('revealSeen' in Rmid), 'departure does not add revealSeen');
  eq(Rmid.stageSeq, seqRmid, 'departure in REVEAL keeps stageSeq');
  ok(G.activeSeats(Rmid).length === 2, 'active seats reduced to 2');
  // 剩余两人仍在 REVEAL 本地看本子，结果按全部册子本地计算（含离席者）
  const rmidInfo = G.resultInfo(Rmid);
  eq(rmidInfo.totalAlbums, 3, 'local result still includes departed album');
  eq(Rmid.phase, 'REVEAL', 'not auto advanced to RESULT after departure');
  const R = newGame(3, { timed: false, wordMode: 'free' });
  for (let st = 0; st < 3; st++) submitAll(R, 100 + st * 10);
  eq(R.phase, 'REVEAL', 'R in REVEAL');
  R.acts['1'] = G.makeAct(1, 'submit', { kind: 'guess', text: 'y' }, 500, R.stageSeq);
  const R2 = G.markDeparted(R, 1, { now: 600 });
  eq(R2, R, 'same state');
  ok(!R.acts['1'], 'departed act removed R');
  eq(R.phase, 'REVEAL', 'remaining active stay in REVEAL until host ends game');
  ok(!('revealSeen' in R) && !('result' in R), 'no shared reveal/result fields after departure');
  // RESULT 阶段离席不回溯结果
  const S4 = newGame(4, { timed: false, wordMode: 'free' });
  S4.phase = 'RESULT';
  S4.result = G.resultInfo(S4);
  const beforeResult = JSON.stringify(S4.result);
  G.markDeparted(S4, 2, { now: 700 });
  eq(S4.phase, 'RESULT', 'RESULT unaffected by departure with >=2 active');
  eq(JSON.stringify(S4.result), beforeResult, 'result not retroactively changed');

  // 计分包含离席者得分
  const D = makeScoringState();
  setAlbumTexts(D, 0, ['猫', null, '猫', null, '猫'], { 1: true, 3: true });
  D.phase = 'REVEAL';
  D.departed = [1];
  const dd = G.scoreAlbum(D, 0);
  eq(dd.scores, { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }, 'scoreAlbum includes departed seat1 page');
  eq(dd.mvp, [1, 3], 'mvp includes departed seat1');

  // 在座 < 2 -> waiting
  const A = newGame(3, { timed: false, wordMode: 'free' });
  A.wordMode = 'free'; A.timed = false;
  const dep1 = G.markDeparted(A, 1, { now: 10 });
  eq(dep1.phase, 'PROMPT', 'active 2 still playing');
  eq(G.activeSeats(dep1), [0, 2], 'active 2');
  const dep2 = G.markDeparted(dep1, 2, { now: 20 });
  eq(dep2.phase, 'waiting', 'active <2 -> waiting');
  eq(dep2.gameNo, 1, 'waiting keeps gameNo');
  eq(dep2.pending, { wordMode: 'free', timed: false }, 'waiting keeps pending');
  // 重复离席 / 非法座位无副作用
  const X = newGame(3, { timed: false, wordMode: 'free' });
  eq(G.markDeparted(X, 9, { now: 1 }), X, 'unknown seat no-op');
  G.markDeparted(X, 1, { now: 2 });
  const dep = JSON.stringify(X.departed);
  G.markDeparted(X, 1, { now: 3 });
  eq(JSON.stringify(X.departed), dep, 'duplicate departure no-op');
}

/* ============================================================
   14. toWaiting / 再来一局
   ============================================================ */
section('14. toWaiting / 再来一局');
{
  const S = newGame(3, { timed: false, wordMode: 'free', gameNo: 4 });
  S.phase = 'TASK'; S.step = 1; S.albums[0].pages[0] = { author: 0, missing: false, text: 'x' };
  S.acts['1'] = G.makeAct(1, 'submit', { kind: 'draw', drawing: TINY_DRAWING }, 100, S.stageSeq);
  const w = G.toWaiting(S);
  eq(w, { schema: 1, phase: 'waiting', gameNo: 4, pending: { wordMode: 'free', timed: false } }, 'toWaiting shape/pending');
  ok(!('albums' in w) && !('acts' in w) && !('order' in w), 'toWaiting clears game fields');
  eq(w.gameNo, 4, 'gameNo preserved');
  const wOverride = G.toWaiting(S, { wordMode: 'cards', timed: true });
  eq(wOverride.pending, { wordMode: 'cards', timed: true }, 'toWaiting override pending');
  const w2 = G.createWaitingState({ gameNo: 4, wordMode: 'cards', timed: true });
  const w3 = G.toWaiting(w2);
  eq(w3, w2, 'toWaiting on waiting idempotent');
  // 再来一局 createGame gameNo+1
  const next = G.createGame({
    seats: seats(3), wordMode: w.pending.wordMode, timed: w.pending.timed,
    gameNo: w.gameNo + 1, bank: W, rng: makeRng(9), now: 5000,
  });
  eq(next.gameNo, 5, 'next game gameNo+1');
  eq(next.phase, 'PROMPT', 'new game fresh PROMPT');
  eq(next.albums.every(a => a.pages.every(p => p === null)), true, 'new game pages empty');
  eq(next.acts, {}, 'new game acts empty');
  ok(!('revealSeen' in next), 'new game has no revealSeen');
  ok(!('album' in next) && !('stampResults' in next), 'new game has no legacy album/stampResults');
  ok(!('result' in next), 'new game has no stored result');
  ok(!('deck' in next) && !('deckCursor' in next) && !('wordRerolls' in next), 'new game has no deck/reroll fields');
  eq(next.wordOffers, {}, 'new game free mode has no offers');
}

/* ============================================================
   15. mergeState
   ============================================================ */
section('15. mergeState');
{
  // 等待态合并
  const wh = G.createWaitingState({ gameNo: 1, wordMode: 'free', timed: false });
  const wm = G.createWaitingState({ gameNo: 1, wordMode: 'cards', timed: true });
  const mh = G.mergeState(wh, wm, { isHost: true, seat: 0 });
  eq(mh.pending, { wordMode: 'free', timed: false }, 'host pending wins');
  const mm = G.mergeState(wm, wh, { isHost: false, seat: 1 });
  eq(mm.pending, { wordMode: 'free', timed: false }, 'member uses remote host pending');
  eq(G.mergeState(wh, G.createWaitingState({ gameNo: 2, wordMode: 'free', timed: true }), { isHost: true, seat: 0 }).gameNo, 2, 'waiting gameNo max');
  // 本地 waiting 远端 game -> 以远端为准
  const game = newGame(3, { timed: false, wordMode: 'free', gameNo: 2 });
  const mWaitGame = G.mergeState(wh, game, { isHost: false, seat: 1 });
  eq(mWaitGame.phase, 'PROMPT', 'local waiting remote game -> remote game');
  // 本地 game 远端 waiting -> 成员跟等待态，房主保留 game
  const mMemberWait = G.mergeState(game, G.createWaitingState({ gameNo: 2, wordMode: 'free', timed: false }), { isHost: false, seat: 1 });
  eq(mMemberWait.phase, 'waiting', 'member follows remote waiting');
  const mHostWait = G.mergeState(game, G.createWaitingState({ gameNo: 2, wordMode: 'free', timed: false }), { isHost: true, seat: 0 });
  eq(mHostWait.phase, 'PROMPT', 'host keeps local game against old waiting snapshot while playing');

  // 同局 host：房主字段以本地为准，远端有效 acts 合并，过期/非法丢弃，departed 并集
  const hostLocal = newGame(3, { timed: false, wordMode: 'free', gameNo: 3 });
  const remote = G.clone(hostLocal);
  remote.phase = 'REVEAL'; remote.stageSeq = 99;
  remote.albums[0].pages[0] = { author: 0, missing: false, text: '远端乱写' };
  remote.departed = [2];
  // 有效 act：seat1 submit prompt
  remote.acts = {
    1: G.makeAct(1, 'submit', { kind: 'prompt', text: '二' }, 200, hostLocal.stageSeq),
    2: G.makeAct(2, 'submit', { kind: 'prompt', text: '已离席' }, 200, hostLocal.stageSeq),
  };
  // local 已收到 seat1 旧阶段无效 act（不应保留）
  hostLocal.acts = { 1: G.makeAct(1, 'seen', {}, 100, hostLocal.stageSeq) };
  const mergedH = G.mergeState(hostLocal, remote, { isHost: true, seat: 0 });
  eq(mergedH.phase, 'PROMPT', 'host phase authoritative');
  eq(mergedH.stageSeq, hostLocal.stageSeq, 'host stageSeq authoritative');
  eq(mergedH.albums[0].pages[0], null, 'host albums authoritative');
  eq(mergedH.departed, [2], 'departed union');
  ok(mergedH.acts['1'] && mergedH.acts['1'].type === 'submit', 'valid remote act merged');
  ok(!mergedH.acts['2'], 'act from departed seat dropped');
  // 过期 stageSeq remote act 丢弃
  const remote2 = G.clone(hostLocal);
  remote2.acts = { 1: G.makeAct(1, 'submit', { kind: 'prompt', text: '过期' }, 300, hostLocal.stageSeq - 5) };
  const mergedH2 = G.mergeState(hostLocal, remote2, { isHost: true, seat: 0 });
  ok(!mergedH2.acts['1'], 'stale remote act dropped on host merge');
  // 房主保留本地修订号 meta
  remote.rev = 77; remote._ts = 555; remote._pushId = 'p1';
  const mergedMeta = G.mergeState(hostLocal, remote, { isHost: true, seat: 0 });
  eq([mergedMeta.rev, mergedMeta._ts, mergedMeta._pushId], [77, 555, 'p1'], 'meta copied from remote');

  // 成员：采用远端房主字段，保留自己未确认 acts，过期丢弃
  const hState = newGame(3, { timed: false, wordMode: 'free', gameNo: 4 });
  const memLocal = G.clone(hState);
  const myAct = G.makeAct(1, 'submit', { kind: 'prompt', text: '我的提交' }, 500, memLocal.stageSeq);
  memLocal.acts = { 1: myAct };
  const memRemote = G.clone(hState);
  memRemote.phase = 'PROMPT';
  memRemote.acts = {};
  const mergedM = G.mergeState(memLocal, memRemote, { isHost: false, seat: 1 });
  ok(mergedM.acts['1'] && mergedM.acts['1'].id === myAct.id, 'member own pending act preserved');
  eq(mergedM.phase, memRemote.phase, 'member remote host field used');
  // 远端推进导致自己 act 过期 -> 丢弃
  const memRemoteAdvanced = G.clone(memRemote);
  memRemoteAdvanced.stageSeq = memLocal.stageSeq + 1;
  memRemoteAdvanced.phase = 'TASK'; memRemoteAdvanced.step = 1;
  const mergedM2 = G.mergeState(memLocal, memRemoteAdvanced, { isHost: false, seat: 1 });
  ok(!mergedM2.acts['1'], 'stale own act dropped when remote advanced');
  eq(mergedM2.stageSeq, memRemoteAdvanced.stageSeq, 'member takes remote stageSeq');
  // 远端已包含自己 act 相同 id -> 保留/不再重推（actRelevant 可能不通过但仍保留已经确认？）
  const memRemoteWithAct = G.clone(memLocal);
  const mergedM3 = G.mergeState(memLocal, memRemoteWithAct, { isHost: false, seat: 1 });
  ok(mergedM3.acts['1'] && mergedM3.acts['1'].id === myAct.id, 'same id remote act retained');
  // 跨局丢弃旧 acts
  const newerGame = newGame(3, { timed: false, wordMode: 'free', gameNo: 5 });
  const mergedNew = G.mergeState(memLocal, newerGame, { isHost: false, seat: 1 });
  eq(mergedNew.gameNo, 5, 'newer gameNo wins');
  eq(mergedNew.acts, {}, 'old acts dropped across games');
  // gameNo 大者为准 host too
  const mergedNewHost = G.mergeState(memLocal, newerGame, { isHost: true, seat: 0 });
  eq(mergedNewHost.gameNo, 5, 'host adopts newer gameNo');
  eq(mergedNewHost.acts, {}, 'host drops old acts across games');
  // 空合并
  eq(G.mergeState(null, null, {}), null, 'merge null null');
  eq(G.mergeState(null, game, { isHost: false, seat: 1 }).gameNo, game.gameNo, 'merge null local');
  ok(G.mergeState(game, null, { isHost: false, seat: 1 }).gameNo === game.gameNo, 'merge null remote');
  // 成员 host 字段 drift 相关字段都在 HOST_FIELDS
  for (const k of ['phase', 'stageSeq', 'order', 'names', 'departed', 'wordMode', 'timed', 'wordOffers', 'deadline', 'hostNow', 'step', 'albums']) {
    ok(G.HOST_FIELDS.indexOf(k) >= 0, 'HOST_FIELDS includes ' + k);
  }
  for (const k of ['deck', 'deckCursor', 'wordRerolls', 'revealSeen', 'result', 'album', 'stampResults']) {
    ok(G.HOST_FIELDS.indexOf(k) < 0, 'HOST_FIELDS removed ' + k);
  }
}

/* ============================================================
   16. 文案 / 辅助
   ============================================================ */
section('16. 文案 / 辅助');
{
  eq(G.outcomeLabel('success'), '居然传到了', 'outcomeLabel success');
  eq(G.outcomeLabel('half'), '一半一半', 'outcomeLabel half');
  eq(G.outcomeLabel('offtrack'), '跑偏了', 'outcomeLabel offtrack');
  eq(G.outcomeSubtitle('success'), '最后一猜和原题一模一样', 'outcomeSubtitle success');
  eq(G.outcomeSubtitle('half'), '最后一猜接住了上一棒，但和原题不一样', 'outcomeSubtitle half');
  eq(G.outcomeSubtitle('offtrack'), '最后一猜和原题不一样', 'outcomeSubtitle offtrack');
  eq(G.pageKindLabel('prompt'), '出题', 'pageKindLabel prompt');
  eq(G.pageKindLabel('draw'), '画', 'pageKindLabel draw');
  eq(G.pageKindLabel('guess'), '猜', 'pageKindLabel guess');
  eq(G.missingPlaceholder('prompt'), '未出题', 'missing prompt');
  eq(G.missingPlaceholder('draw'), '（这页没来得及画）', 'missing draw');
  eq(G.missingPlaceholder('guess'), '（没来得及猜）', 'missing guess');
  eq(G.phaseLabel('PROMPT'), '出题', 'phaseLabel PROMPT');
  eq(G.phaseLabel({ phase: 'TASK', step: 1 }), '画', 'phaseLabel TASK draw');
  eq(G.phaseLabel({ phase: 'TASK', step: 2 }), '猜', 'phaseLabel TASK guess');
  eq(G.phaseLabel('REVEAL'), '揭晓', 'phaseLabel REVEAL');
  eq(G.phaseLabel('RESULT'), '全场结果', 'phaseLabel RESULT');
  eq(G.phaseLabel('STAMP'), '等候室', 'phaseLabel STAMP removed fallback');
  eq(G.phaseLabel('waiting'), '等候室', 'phaseLabel waiting');
  ok(G.errorText('PENDING').indexOf('稍等') >= 0, 'errorText PENDING');
  ok(G.errorText('not-all-seen') === '操作失败，请重试', 'errorText not-all-seen removed fallback');
  ok(G.errorText('anything') === '操作失败，请重试', 'errorText fallback');
  const S = newGame(3, { timed: false, wordMode: 'free' });
  eq(G.nameOf(S, 1), '玩家1', 'nameOf');
  eq(G.validateName(' 小明 ').name, '小明', 'validateName trim');
  eq(G.validateName('一'.repeat(12)).ok, true, 'validateName 12 chars');
  eq(G.validateName('一'.repeat(13)).ok, false, 'validateName 13 chars rejected');
  eq(G.validateName('  ').ok, false, 'validateName blank rejected');
  // submitAct 仅接受 submit；重复提交本地锁定 PENDING
  const Q = newGame(3, { timed: false, wordMode: 'cards' });
  const qReroll = G.submitAct(Q, 1, 'rerollWords', {}, 100);
  ok(!qReroll.ok && qReroll.error === 'INVALID_ACT', 'submitAct rerollWords rejected');
  const qSeen = G.submitAct(Q, 1, 'seen', {}, 101);
  ok(!qSeen.ok && qSeen.error === 'INVALID_ACT', 'submitAct seen rejected');
  const srHost = G.submitAct(Q, 0, 'submit', { kind: 'prompt', text: '题' }, 103);
  ok(srHost.ok, 'submitAct own submit queued');
  const srDup = G.submitAct(Q, 0, 'submit', { kind: 'prompt', text: '改' }, 104);
  ok(!srDup.ok && srDup.error === 'PENDING', 'submitAct locked once queued');
  const srMember = G.submitAct(Q, 1, 'submit', { kind: 'prompt', text: '题1' }, 105);
  ok(srMember.ok, 'submitAct member submit queued');
  // hostTick 应用 acts
  const changed = G.hostTick(Q, { now: 200 });
  ok(changed, 'hostTick changed state');
  eq(JSON.stringify(Q.acts), '{}', 'acts cleared after hostTick');
  eq(Q.albums[0].pages[0].text, '题', 'hostTick applied seat0 submit');
  eq(Q.albums[G.pageFor(Q, 1, 0).albumIndex].pages[0].text, '题1', 'hostTick applied seat1 submit');
  ok(!G.actRelevantToState(Q, srHost.act), 'applied submit act no longer relevant');
  const staleMember = G.clone(Q);
  staleMember.acts = { '0': G.clone(srHost.act) };
  const mergedStale = G.mergeState(staleMember, Q, { seat: 0, isHost: false });
  ok(!mergedStale.acts || !mergedStale.acts['0'], 'member merge does not resurrect applied submit');
  eq(Q.phase, 'PROMPT', '2/3 seats still PROMPT after hostTick');
  const srLast = G.submitAct(Q, 2, 'submit', { kind: 'prompt', text: '题2' }, 205);
  ok(srLast.ok, 'submitAct last seat queued');
  G.hostTick(Q, { bank: W, rng: makeRng(2), now: 206 });
  eq(Q.phase, 'TASK', 'all seats applied advances to TASK');
  eq(Q.step, 1, 'advanced to draw step');
  const pfLast = G.pageFor(Q, 2, 0);
  eq(Q.albums[pfLast.albumIndex].pages[0].text, '题2', 'hostTick applied seat2 submit');
}


/* ============================================================
   汇总
   ============================================================ */
console.log('\n========================================');
console.log('通过: ' + passed + '，失败: ' + failed);
if (failed > 0) {
  console.error('失败项:');
  failures.slice(0, 40).forEach(f => console.error(' - ' + f));
  process.exit(1);
}
console.log('全部通过');
