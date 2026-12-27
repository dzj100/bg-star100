/**
 * 迷你剧本杀 · 核心逻辑单测（node mini-jubensha/test-core.js）
 */
'use strict';

const SCRIPTS = require('./scripts-data.js');
const G = require('./game.js');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; return; }
  failed++;
  console.error('FAIL:', msg);
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  ok(sa === sb, msg + ' (got ' + sa + ', want ' + sb + ')');
}

/* ============ 剧本数据校验 ============ */
const ids = new Set();
const counts = {};
SCRIPTS.forEach(function (s) {
  ok(!!s.id && !ids.has(s.id), 'script id unique: ' + s.id);
  ids.add(s.id);
  counts[s.players] = (counts[s.players] || 0) + 1;
  ok([3, 4, 5, 6].indexOf(s.players) >= 0, s.id + ' players 3~6');
  ok(s.roles.length === s.players, s.id + ' roles count = players');
  const story = s.kind === 'story';
  if (story) {
    ok(s.searchRounds === 0, s.id + ' story has no search rounds');
    eq(s.clues, [], s.id + ' story has no clues');
    ok(!!s.truth && s.truth.culpritId === '' && !!s.truth.recap && !!s.truth.letter, s.id + ' story truth fields');
  } else {
    ok(s.clues.length > 0, s.id + ' has clues');
    ok(!!s.truth && !!s.truth.culpritId && !!s.truth.recap, s.id + ' truth');
    ok(s.roles.some(function (r) { return r.id === s.truth.culpritId; }), s.id + ' culprit role exists');
    ok(!!s.voteQuestion, s.id + ' voteQuestion');
  }
  ok(!!s.title && !!s.description && !!s.story && !!s.story.background, s.id + ' story fields');
  ok(s.truth.chain && s.truth.chain.length >= 2, s.id + ' truth chain');
  const roleIds = new Set();
  s.roles.forEach(function (r) {
    ok(!!r.id && !roleIds.has(r.id), s.id + ' role id unique: ' + r.id);
    roleIds.add(r.id);
    ok(!!r.name && !!r.profession && !!r.background && !!r.secret, s.id + ' role complete: ' + r.id);
    ok(Array.isArray(r.knows) && Array.isArray(r.goals), s.id + ' role arrays: ' + r.id);
  });
  const clueIds = new Set();
  const perRound = {};
  s.clues.forEach(function (c) {
    ok(!!c.id && !clueIds.has(c.id), s.id + ' clue id unique: ' + c.id);
    clueIds.add(c.id);
    ok(!!c.title && !!c.text, s.id + ' clue content: ' + c.id);
    ok(c.round >= 1 && c.round <= s.searchRounds, s.id + ' clue round in range: ' + c.id);
    perRound[c.round] = (perRound[c.round] || 0) + 1;
  });
  for (let r = 1; r <= s.searchRounds; r++) {
    ok((perRound[r] || 0) > 0, s.id + ' round ' + r + ' has clues');
    if (s.searchMode === 'deal') {
      eq(perRound[r] || 0, s.players * s.cluesPerPlayer, s.id + ' round ' + r + ' clues = players*per');
    }
  }
  ok(!!s.source && !!s.source.license, s.id + ' source license');
});
[3, 4, 5, 6].forEach(function (n) {
  ok((counts[n] || 0) >= 1, 'coverage for ' + n + ' players');
});
ok(SCRIPTS.length === 22, '22 scripts bundled, got ' + SCRIPTS.length);
eq(G.scriptsForCount(3).length, 6, 'six 3p scripts');
eq(G.scriptsForCount(4).length, 9, 'nine 4p scripts');
eq(G.scriptsForCount(5).length, 6, 'six 5p scripts');
eq(G.scriptsForCount(6).length, 1, 'one 6p script');
['dsh-photo-studio', 'dsh-midnight-radio', 'dsh-unopened-letter', 'dsh-three-medicines', 'dsh-vault-copper-tape', 'dsh-annual-party'].forEach(function (id) {
  ok(!!G.getScript(id), 'DSH script bundled: ' + id);
});
ok(G.isStory(G.getScript('dsh-unopened-letter')), '03 marked as story');
ok(!G.isStory(G.getScript('dsh-photo-studio')), '01 is a mystery');

/* ============ 名称 / 待定 / 开局 ============ */
eq(G.validateName('  '), '', 'empty name rejected');
eq(G.validateName('一二三四五六七八九十十一二'), '', '13-char name rejected');
eq(G.validateName(' 小 明 '), '小 明', 'name trimmed');
eq(G.validateName('a\u0000b'), 'ab', 'control chars stripped');

eq(G.normalizePending({}, { scriptId: 'stopped-clock' }), { scriptId: 'stopped-clock' }, 'normalize valid script');
eq(G.normalizePending({}, { scriptId: 'nope' }), { scriptId: '' }, 'normalize invalid script');
eq(G.normalizePending({ scriptId: 'stopped-clock' }, {}), { scriptId: 'stopped-clock' }, 'normalize keeps current');
eq(G.normalizePending({ scriptId: 'stopped-clock' }, { scriptId: 'night-show' }), { scriptId: 'night-show' }, 'normalize patch override');

const clock = G.getScript('stopped-clock');
ok(G.canStart(clock, 3, ''), 'canStart 3p');
ok(!G.canStart(clock, 4, ''), 'cannot start 3p script with 4 players');
ok(!G.canStart(clock, 3, 'night-show'), 'cannot start mismatched pending');
eq(G.autoPickScript(3).id, 'stopped-clock', 'autoPick 3p');
eq(G.autoPickScript(4).id, 'audit-midnight', 'autoPick 4p');
eq(G.autoPickScript(5).id, 'blackout-inn', 'autoPick 5p');
eq(G.autoPickScript(6).id, 'night-show', 'autoPick 6p');
ok(G.autoPickScript(2) === null, 'autoPick 2p none');

const stA = G.createGameState(clock, ['甲', '乙', '丙'], 12345, 1000);
const stB = G.createGameState(clock, ['甲', '乙', '丙'], 12345, 2000);
eq(stA.roles, stB.roles, 'role assignment deterministic by seed');
eq(stA.seats, ['甲', '乙', '丙'], 'seats kept');
eq(stA.phase, 'playing', 'phase playing');
eq(stA.step, 0, 'starts at reading step');
eq(stA.games, undefined, 'no stray fields');
ok(!('truth' in stA) && !('result' in stA) && !('culpritId' in stA), 'state contains no spoiler fields');
eq(new Set(stA.roles).size, 3, 'all roles assigned once');

/* ============ 流程 ============ */
const flow2 = G.flowOf(clock).map(function (f) { return f.type + (f.round || ''); });
eq(flow2, ['reading', 'search1', 'discuss1', 'search2', 'discuss2', 'vote', 'reveal'], '2-round flow');
const show = G.getScript('night-show');
const flow1 = G.flowOf(show).map(function (f) { return f.type + (f.round || ''); });
eq(flow1, ['reading', 'search1', 'discuss1', 'vote', 'reveal'], '1-round flow');
const letter = G.getScript('dsh-unopened-letter');
eq(G.flowOf(letter).map(function (f) { return f.type + (f.round || ''); }), ['reading', 'discuss1', 'reveal'], 'story flow skips search and vote');
const stStory = G.createGameState(letter, ['甲', '乙', '丙', '丁'], 4321, 1000);
let advStory = G.advance(stStory);
eq(G.stepInfo(advStory, letter).type, 'discuss', 'story advances to share');
eq(G.stepInfo(advStory, letter).round, 1, 'story share round 1');
ok(G.getSearchView(advStory, letter, 0) === null, 'story has no search view');
advStory = G.advance(advStory);
eq(G.stepInfo(advStory, letter).type, 'reveal', 'story advances to reveal');
ok(G.isFinalStep(advStory, letter), 'story reveal is final');
eq(G.advance(advStory).step, advStory.step, 'story advance caps at reveal');
for (var sid of ['dsh-photo-studio', 'dsh-midnight-radio', 'dsh-three-medicines', 'dsh-vault-copper-tape', 'dsh-annual-party']) {
  const sc = G.getScript(sid);
  ok(sc && sc.searchMode === 'public' && sc.searchRounds === 1, sid + ' public 1-round');
  const stSc = G.createGameState(sc, ['甲', '乙', '丙', '丁'], 42, 1000);
  stSc.step = 1;
  const sv = G.getSearchView(stSc, sc, 0);
  ok(sv && sv.mode === 'public' && sv.cards.length === sc.clues.length, sid + ' public view exposes all clues');
}
eq(G.stepInfo(stA, clock).type, 'reading', 'step 0 reading');
let adv = G.advance(stA);
eq(adv.step, 1, 'advance to 1');
eq(G.stepInfo(adv, clock).type, 'search', 'step 1 search');
for (let i = 0; i < 20; i++) adv = G.advance(adv);
eq(G.stepInfo(adv, clock).type, 'reveal', 'advance caps at reveal');
ok(G.isFinalStep(adv, clock), 'final step hint');
ok(!G.isFinalStep(stA, clock), 'not final at reading');

/* ============ 搜证分配 ============ */
const h1 = G.dealForRound(stA, clock, 1);
const h2 = G.dealForRound(stA, clock, 1);
eq(h1, h2, 'deal deterministic');
eq(h1.length, 3, 'deal per seat');
h1.forEach(function (h, i) { eq(h.length, 1, 'seat ' + i + ' gets 1 clue'); });
const flat = h1.reduce(function (a, b) { return a.concat(b); }, []).sort();
const expectIds = G.roundClues(clock, 1).map(function (c) { return c.id; }).sort();
eq(flat, expectIds, 'all round clues dealt exactly once');
const stSeed2 = G.createGameState(clock, ['甲', '乙', '丙'], 99999, 1000);
const hSeed2 = G.dealForRound(stSeed2, clock, 1);
ok(JSON.stringify(h1) !== JSON.stringify(hSeed2), 'different seed changes deal (almost always)');

const stDeal = G.cloneState(stA);
stDeal.step = 1;
const sv0 = G.getSearchView(stDeal, clock, 0);
ok(sv0 && sv0.mode === 'deal' && sv0.cards.length === 1, 'search view own cards');
eq(sv0.cards[0].clueId, h1[0][0], 'search view matches hand');
eq(sv0.othersCount, 2, 'others clue count');
ok(!sv0.myReady && sv0.readyCount === 0 && sv0.activeCount === 3, 'initial ready status');
eq(G.getSearchView(G.cloneState(stA), clock, 0), null, 'no search view during reading');

const stShow = G.createGameState(show, ['a', 'b', 'c', 'd', 'e', 'f'], 777, 1000);
stShow.step = 1;
const svPub = G.getSearchView(stShow, show, 2);
ok(svPub.mode === 'public' && svPub.cards.length === 5, 'public mode exposes all round clues');
eq(svPub.othersCount, 0, 'public mode no others count');
ok(G.roundClues(show, 1).every(function (c) { return svPub.cards.some(function (x) { return x.clueId === c.id; }); }), 'public clues complete');

eq(G.clueKey(stDeal, 1, 'c1'), 'mj:flip:stopped-clock:1:12345:1:c1', 'clueKey stable');

/* ============ ready / departed ============ */
let s = G.markReady(stDeal, 0, 100);
ok(G.isReady(s, 0) && !G.isReady(s, 1), 'markReady seat0');
ok(!G.allReady(s), 'not all ready');
s = G.markReady(s, 1, 101);
s = G.markReady(s, 2, 102);
ok(G.allReady(s), 'all ready');
eq(G.readyCount(s), 3, 'ready count 3');
s = G.advance(s);
ok(!G.isReady(s, 0) && !G.allReady(s), 'ready resets on next step');
s = G.markReady(s, 3, 103); // seat beyond active? ignored
const dep = G.markDeparted(s, 2);
eq(G.activeSeats(dep), [0, 1], 'departed removed from active');
let s2 = G.markReady(dep, 0, 200);
s2 = G.markReady(s2, 1, 201);
ok(G.allReady(s2), 'allReady ignores departed seat');
ok(!G.isReady(dep, 2), 'action did not mutate original state');

/* ============ 投票与结算 ============ */
let v = G.cloneState(stA);
v.step = 5;
v = G.submitVote(v, 0, 'shen', 100);
v = G.submitVote(v, 1, 'shen', 101);
v = G.submitVote(v, 2, 'gu', 102);
ok(G.allVoted(v), 'all voted');
eq(G.votedCount(v), 3, 'voted count');
let r = G.resultInfo(v, clock);
ok(r.culpritId === 'shen' && r.culpritName === '沈曼', 'culprit info');
eq(r.tally.shen, 2, 'tally shen');
eq(r.solved, true, 'majority solved');
eq(r.correctCount, 2, 'correct count');
eq(r.totalVoters, 3, 'total voters');
eq(r.voters.find(function (x) { return x.seat === 2; }).correct, false, 'wrong voter flagged');
eq(r.voters.find(function (x) { return x.seat === 0; }).roleName, G.roleName(clock, stA.roles[0]), 'voter own role name');

let vTie = G.cloneState(stA);
vTie = G.submitVote(vTie, 0, 'shen', 1);
vTie = G.submitVote(vTie, 1, 'gu', 2);
r = G.resultInfo(vTie, clock);
ok(r.tie && !r.solved, 'tie not solved');
eq(r.correctCount, 1, 'one correct vote');

let vDep = G.markDeparted(G.submitVote(v, 1, 'shen', 103), 1);
vDep.votes[1] = { target: 'shen', at: 103 };
r = G.resultInfo(vDep, clock);
eq(r.totalVoters, 2, 'departed excluded from voters');
ok(G.allVoted(vDep), 'allVoted ignores departed');
eq(G.resultInfo(stA, clock).votedCount, 0, 'no votes yet');

/* ============ 状态合并 / 漂移 / 自己的字段 ============ */
const hostState = G.markReady(G.cloneState(stA), 0, 500);
hostState.ready[1] = { step: 0, at: 400 };
const remoteMember = G.cloneState(stA);
remoteMember.ready = { 1: { step: 0, at: 450 }, 2: { step: 0, at: 460 } };
remoteMember.step = 0;
const mergedHost = G.mergeState(hostState, remoteMember, { seat: 0, isHost: true });
eq(mergedHost.ready[0], { step: 0, at: 500 }, 'host keeps local own ready');
eq(mergedHost.ready[1].at, 450, 'newer member ready wins');
eq(mergedHost.ready[2].at, 460, 'member ready 2 kept');
eq(mergedHost.seats, stA.seats, 'host seats authority');

const memberLocal = G.markReady(G.cloneState(stA), 1, 600);
const memberRemote = G.cloneState(stA);
memberRemote.ready = { 0: { step: 0, at: 550 } };
const mergedMember = G.mergeState(memberLocal, memberRemote, { seat: 1, isHost: false });
eq(mergedMember.ready[1], { step: 0, at: 600 }, 'member keeps local newer own ready');
eq(mergedMember.ready[0].at, 550, 'member merges host ready');
ok(G.checkOwnMismatch(memberLocal, memberRemote, 1), 'own mismatch when remote missing ready');
ok(!G.checkOwnMismatch(memberLocal, mergedMember, 1), 'no mismatch when remote has equal ready');
memberRemote.ready[1] = { step: 0, at: 700 };
ok(!G.checkOwnMismatch(memberLocal, memberRemote, 1), 'no mismatch when remote newer');
ok(G.checkHostDrift(stA, Object.assign({}, G.cloneState(stA), { step: 1 })), 'host drift on step');
ok(!G.checkHostDrift(stA, Object.assign({}, G.cloneState(stA), { ready: { 1: { step: 0, at: 1 } } })), 'no host drift on member ready');
const reorder = { pending: {}, schema: G.SCHEMA };
ok(!G.checkHostDrift(G.cloneState(stA), JSON.parse(JSON.stringify(stA))), 'no drift after JSON roundtrip');
ok(G.mergeState(null, remoteMember, { seat: 1, isHost: false }).scriptId === clock.id, 'merge with null local');
const hostNoPhase = { schema: 1, pending: { scriptId: '' } };
eq(G.mergeState(hostNoPhase, remoteMember, { seat: 0, isHost: true }).phase, 'playing', 'host accepts remote playing when local waiting');
eq(G.mergeState(G.cloneState(stA), { schema: 1, pending: {} }, { seat: 1, isHost: false }).phase, 'playing', 'member ignores remote waiting when local playing');

const voteMergeA = G.submitVote(G.cloneState(stA), 1, 'shen', 800);
const voteMergeB = G.submitVote(G.cloneState(stA), 1, 'gu', 700);
eq(G.mergeState(voteMergeA, voteMergeB, { seat: 1, isHost: false }).votes[1].target, 'shen', 'newer vote wins');

/* ============ 规则：不把结果写入 state ============ */
const keys = Object.keys(v);
ok(keys.indexOf('result') < 0 && keys.indexOf('truth') < 0 && keys.indexOf('culprit') < 0, 'votes state has no result/truth');

console.log('test-core: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
