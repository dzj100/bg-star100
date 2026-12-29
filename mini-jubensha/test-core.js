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

function startedState(script, seats, seed, now, roleIds) {
  let st = G.createGameState(script, seats, seed, now);
  const ids = roleIds || script.roles.map(function (r) { return r.id; });
  ids.forEach(function (rid, i) {
    st = G.toggleRoleClaim(st, script, i, rid, now + i + 1);
  });
  return G.startReading(st, script);
}

const claim0 = G.createGameState(clock, ['甲', '乙', '丙'], 12345, 1000);
ok(G.isClaiming(claim0), 'new game starts in claiming');
eq(claim0.seats, ['甲', '乙', '丙'], 'seats kept');
eq(claim0.phase, 'playing', 'phase playing');
eq(claim0.step, 0, 'starts at reading step');
eq(claim0.games, undefined, 'no stray fields');
ok(claim0.roles.length === 0, 'roles empty before claiming');
eq(claim0.claims, {}, 'claims empty before claiming');
ok(!('truth' in claim0) && !('result' in claim0) && !('culpritId' in claim0), 'state contains no spoiler fields');

let cv0 = G.getClaimView(claim0, clock, 0);
ok(cv0 && cv0.roles.length === 3 && cv0.claimedCount === 0 && !cv0.allClaimed, 'initial claim view');
ok(cv0.roles.every(function (r) { return r.canClaim && !r.claimedBy; }), 'all roles claimable initially');
const claimA = G.setRoleClaim(claim0, clock, 0, 'gu', true, 100);
eq(claimA.claims.gu, { by: 0, on: true, at: 100 }, 'claim entry recorded');
eq(G.claimedRoleOfSeat(claimA, clock, 0), 'gu', 'claimed role of seat');
eq(G.roleClaimSeat(claimA, clock, 'gu'), 0, 'role claim seat');
const cvA = G.getClaimView(claimA, clock, 1);
const guCard = cvA.roles.find(function (r) { return r.id === 'gu'; });
ok(guCard.claimedBy && guCard.claimedBy.seat === 0 && !guCard.canClaim, 'other seat sees taken role');
eq(G.setRoleClaim(claimA, clock, 1, 'gu', true, 110), claimA, 'taken role claim rejected');
const claimCancel = G.toggleRoleClaim(claimA, clock, 0, 'gu', 120);
eq(claimCancel.claims.gu, { by: 0, on: false, at: 120 }, 'owner cancels claim');
eq(G.claimedRoleOfSeat(claimCancel, clock, 0), '', 'cancelled seat has no role');
eq(G.setRoleClaim(claimCancel, clock, 1, 'gu', false, 130), claimCancel, 'non-owner cannot cancel');
const claimSwitch = G.toggleRoleClaim(claimA, clock, 0, 'lu', 140);
eq(G.claimedRoleOfSeat(claimSwitch, clock, 0), 'lu', 'seat switches role');
ok(G.roleClaimSeat(claimSwitch, clock, 'gu') < 0, 'old role released on switch');
ok(claimSwitch.claims.gu.on === false && claimSwitch.claims.lu.on === true, 'claim states after switch');

let cAll = claim0;
cAll = G.toggleRoleClaim(cAll, clock, 0, 'gu', 200);
cAll = G.toggleRoleClaim(cAll, clock, 1, 'lu', 201);
ok(!G.allRolesClaimed(cAll, clock), 'not all claimed yet');
eq(G.startReading(cAll, clock), cAll, 'cannot start reading before all claimed');
eq(G.advance(cAll), cAll, 'cannot advance while claiming');
cAll = G.toggleRoleClaim(cAll, clock, 2, 'shen', 202);
ok(G.allRolesClaimed(cAll, clock), 'all roles claimed');
const cvAll = G.getClaimView(cAll, clock, 2);
ok(cvAll.allClaimed && cvAll.myRoleName === '沈曼', 'claim view after all claimed');
const started = G.startReading(cAll, clock);
ok(!G.isClaiming(started), 'startReading leaves claiming');
eq(started.roles, ['gu', 'lu', 'shen'], 'roles mapped by seat after startReading');
ok(G.getClaimView(started, clock, 0) === null, 'no claim view after reading');
eq(G.toggleRoleClaim(started, clock, 0, 'gu', 300), started, 'cannot change claims after reading');

const stA = started;
const stB = startedState(clock, ['甲', '乙', '丙'], 12345, 1000);
eq(stA.roles, stB.roles, 'claim role mapping deterministic');
eq(new Set(stA.roles).size, 3, 'all roles assigned once');

/* ============ 流程 ============ */
const flow2 = G.flowOf(clock).map(function (f) { return f.type + (f.round || ''); });
eq(flow2, ['reading', 'search1', 'discuss1', 'search2', 'discuss2', 'vote', 'reveal'], '2-round flow');
const show = G.getScript('night-show');
const flow1 = G.flowOf(show).map(function (f) { return f.type + (f.round || ''); });
eq(flow1, ['reading', 'search1', 'discuss1', 'vote', 'reveal'], '1-round flow');
const letter = G.getScript('dsh-unopened-letter');
eq(G.flowOf(letter).map(function (f) { return f.type + (f.round || ''); }), ['reading', 'discuss1', 'reveal'], 'story flow skips search and vote');
const stStory = startedState(letter, ['甲', '乙', '丙', '丁'], 4321, 1000);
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
  const stSc = startedState(sc, ['甲', '乙', '丙', '丁'], 42, 1000);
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
const cpp = clock.cluesPerPlayer;
ok(cpp >= 2, 'stopped-clock has expanded clue count');
h1.forEach(function (h, i) { eq(h.length, cpp, 'seat ' + i + ' gets ' + cpp + ' clues'); });
const flat = h1.reduce(function (a, b) { return a.concat(b); }, []).sort();
const expectIds = G.roundClues(clock, 1).map(function (c) { return c.id; }).sort();
eq(flat, expectIds, 'all round clues dealt exactly once');
const stSeed2 = G.createGameState(clock, ['甲', '乙', '丙'], 99999, 1000);
const hSeed2 = G.dealForRound(stSeed2, clock, 1);
ok(JSON.stringify(h1) !== JSON.stringify(hSeed2), 'different seed changes deal (almost always)');

const stDeal = G.cloneState(stA);
stDeal.step = 1;
const sv0 = G.getSearchView(stDeal, clock, 0);
ok(sv0 && sv0.mode === 'deal' && sv0.cards.length === cpp, 'search view own cards');
eq(sv0.cards[0].clueId, h1[0][0], 'search view matches hand');
eq(sv0.othersCount, (3 - 1) * cpp, 'others clue count');
ok(!sv0.myReady && sv0.readyCount === 0 && sv0.activeCount === 3, 'initial ready status');
eq(G.getSearchView(G.cloneState(stA), clock, 0), null, 'no search view during reading');

const stShow = G.createGameState(show, ['a', 'b', 'c', 'd', 'e', 'f'], 777, 1000);
stShow.step = 1;
const svPub = G.getSearchView(stShow, show, 2);
ok(svPub.mode === 'public' && svPub.cards.length === 18, 'public mode exposes all round clues');
eq(svPub.othersCount, 0, 'public mode no others count');
ok(G.roundClues(show, 1).every(function (c) { return svPub.cards.some(function (x) { return x.clueId === c.id; }); }), 'public clues complete');

/* ============ 线索选择性公开 ============ */
const hidA = h1[0][0], hidB = h1[1][0], hidC = h1[2][0];
eq(sv0.openCards, [], 'deal clues default hidden from others');
eq(sv0.privateOthersCount, (3 - 1) * cpp, 'others clues private by default');
ok(!sv0.cards[0].isPublic, 'own clue default private');
ok(!G.isCluePublic(stDeal, clock, hidB), 'isCluePublic false by default');
eq(G.clueOwnerSeat(stDeal, clock, hidB), 1, 'clueOwnerSeat matches dealt hand');
eq(G.clueOwnerSeat(stDeal, clock, 'missing-clue'), -1, 'clueOwnerSeat unknown clue');
eq(G.isPublicMode(clock), false, 'deal script not public mode');
eq(G.isPublicMode(show), true, 'public script public mode');
eq(G.setCluePublic(stDeal, clock, 0, hidB, true, 10), stDeal, 'non-owner cannot publish clue');
eq(G.setCluePublic(stShow, show, 0, G.roundClues(show, 1)[0].id, true, 10), stShow, 'public mode has no toggle state');
eq(Object.keys(stDeal.publicClues).length, 0, 'setCluePublic does not mutate original');

const pubB = G.setCluePublic(stDeal, clock, 1, hidB, true, 100);
ok(G.isCluePublic(pubB, clock, hidB), 'owner publishes clue');
eq(G.isCluePublic(pubB, clock, hidA), false, 'other clue still private');
eq(pubB.publicClues[hidB], { by: 1, on: true, at: 100 }, 'public clue entry recorded');
eq(Object.keys(stDeal.publicClues).length, 0, 'publish cloned state');
const svAfterPub = G.getSearchView(pubB, clock, 0);
eq(svAfterPub.othersCount, (3 - 1) * cpp, 'others total still counted');
eq(svAfterPub.privateOthersCount, (3 - 1) * cpp - 1, 'published clue removed from private others');
eq(svAfterPub.openCards.length, 1, 'published clue exposed in search view');
eq(svAfterPub.openCards[0].clueId, hidB, 'published clue id');
eq(svAfterPub.openCards[0].ownerSeat, 1, 'published clue owner seat');
eq(svAfterPub.openCards[0].ownerName, '乙', 'published clue owner name');
eq(svAfterPub.openCards[0].isPublic, true, 'published clue flag');
eq(svAfterPub.openCards[0].mine, false, 'published clue not mine for viewer');
const svOwnerB = G.getSearchView(pubB, clock, 1);
ok(svOwnerB.cards[0].isPublic, 'owner sees own clue public');
eq(G.getSearchView(pubB, clock, 1).openCards.length, 0, 'owner does not see own clue in openCards');

const rv0 = G.getRoundCluesForSeat(pubB, clock, 1, 0);
eq(rv0.publicCards.length, 1, 'round view exposes published clue to others');
eq(rv0.privateMine.length, cpp, 'seat0 still sees own private clues in round view');
eq(rv0.privateMine[0].clueId, hidA, 'seat0 private clue is own hand');
const rv1 = G.getRoundCluesForSeat(pubB, clock, 1, 1);
eq(rv1.publicCards.length, 1, 'owner sees published clue in public list');
eq(rv1.privateMine.length, cpp - 1, 'owner published leaves other own clue private');
eq(rv1.privateMine[0].clueId, h1[1][1], 'owner private clue is other hand clue');
const rv2 = G.getRoundCluesForSeat(pubB, clock, 1, 2);
eq(rv2.publicCards.length, 1, 'third player sees published clue');
eq(rv2.privateMine.length, cpp, 'third player still sees own private clues');
eq(rv2.privateMine[0].clueId, hidC, 'third player private clue is own hand');
ok(rv2.privateMine[0].mine && !rv2.privateMine[0].isPublic, 'private mine flags');
ok(G.setCluePublic(pubB, clock, 1, hidB, true, 101) === pubB, 'same state toggle is no-op');

const unpubB = G.setCluePublic(pubB, clock, 1, hidB, false, 200);
ok(!G.isCluePublic(unpubB, clock, hidB), 'owner can retract public clue');
eq(unpubB.publicClues[hidB], { by: 1, on: false, at: 200 }, 'retract keeps newer timestamp');
eq(G.getRoundCluesForSeat(unpubB, clock, 1, 0).publicCards.length, 0, 'retracted clue hidden from others');
const repubB = G.toggleCluePublic(unpubB, clock, 1, hidB, 150);
ok(G.isCluePublic(repubB, clock, hidB), 'toggleCluePublic republishes');
eq(repubB.publicClues[hidB].at, 201, 'toggle timestamp monotonic');

const pcLocal = G.setCluePublic(G.cloneState(stDeal), clock, 1, hidB, true, 300);
const pcRemoteOld = G.setCluePublic(G.cloneState(stDeal), clock, 1, hidB, false, 200);
const pcMergedNew = G.mergeState(pcLocal, pcRemoteOld, { seat: 1, isHost: false });
eq(pcMergedNew.publicClues[hidB].on, true, 'newer member publish wins merge');
eq(pcMergedNew.publicClues[hidB].at, 300, 'newer public timestamp kept');
const pcMergedOld = G.mergeState(pcRemoteOld, pcLocal, { seat: 1, isHost: false });
eq(pcMergedOld.publicClues[hidB].on, true, 'newer clue entry wins regardless side');
const pcBothA = G.setCluePublic(G.cloneState(stDeal), clock, 0, hidA, true, 310);
const pcBothB = G.setCluePublic(G.cloneState(stDeal), clock, 2, hidC, true, 320);
const pcBoth = G.mergeState(pcBothA, pcBothB, { seat: 0, isHost: true });
ok(G.isCluePublic(pcBoth, clock, hidA) && G.isCluePublic(pcBoth, clock, hidC), 'merge keeps different clue toggles');
ok(G.checkOwnMismatch(pcMergedNew, pcRemoteOld, 1), 'own mismatch when remote older than merged public clue');
ok(G.checkOwnMismatch(pcLocal, G.cloneState(stDeal), 1), 'own mismatch when remote missing own public clue');
ok(!G.checkOwnMismatch(pcLocal, G.cloneState(stDeal), 0), 'other seat public clue does not count as own mismatch');
const pcSameRemote = G.setCluePublic(G.cloneState(stDeal), clock, 1, hidB, true, 300);
ok(!G.checkOwnMismatch(pcLocal, pcSameRemote, 1), 'no own mismatch when remote has equal public clue');
ok(!G.checkOwnMismatch(pcMergedOld, pcLocal, 1), 'no own mismatch when remote has latest public clue');
ok(!G.checkHostDrift(pcLocal, Object.assign({}, G.cloneState(pcLocal), { publicClues: pcRemoteOld.publicClues })), 'public clues not host authoritative');
ok(G.sameValue(JSON.parse(JSON.stringify(pcBoth)).publicClues, pcBoth.publicClues), 'publicClues survive JSON roundtrip');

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
eq(r.voters.find(function (x) { return x.seat === 2; }).win, false, 'caught culprit loses');
eq(r.voters.find(function (x) { return x.seat === 0; }).win, true, 'correct voter wins');
eq(r.voters.find(function (x) { return x.seat === 0; }).roleName, G.roleName(clock, stA.roles[0]), 'voter own role name');

let vEscape = G.cloneState(stA);
vEscape = G.submitVote(vEscape, 0, 'lu', 110);
vEscape = G.submitVote(vEscape, 1, 'gu', 111);
vEscape = G.submitVote(vEscape, 2, 'gu', 112);
r = G.resultInfo(vEscape, clock);
ok(!r.solved, 'culprit not top vote escapes');
eq(r.voters.find(function (x) { return x.seat === 2; }).win, true, 'escaping culprit wins');
eq(r.voters.find(function (x) { return x.seat === 0; }).win, false, 'wrong voter loses');
eq(r.voters.find(function (x) { return x.seat === 1; }).win, false, 'wrong voter 1 loses');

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

const claimMergeA = G.setRoleClaim(claim0, clock, 0, 'gu', true, 400);
const claimMergeB = G.setRoleClaim(claim0, clock, 1, 'lu', true, 410);
const claimMergedBoth = G.mergeState(claimMergeA, claimMergeB, { seat: 0, isHost: true });
ok(G.roleClaimSeat(claimMergedBoth, clock, 'gu') === 0 && G.roleClaimSeat(claimMergedBoth, clock, 'lu') === 1, 'merge keeps different seat claims');
const claimOld = G.setRoleClaim(claim0, clock, 0, 'gu', true, 400);
const claimNew = G.setRoleClaim(claimOld, clock, 0, 'gu', false, 450);
const claimMergedNew = G.mergeState(claimNew, claimOld, { seat: 0, isHost: false });
eq(claimMergedNew.claims.gu.on, false, 'newer claim cancel wins merge');
eq(claimMergedNew.claims.gu.at, 450, 'claim timestamp kept');
ok(G.checkOwnMismatch(claimNew, claimOld, 0), 'own mismatch when remote missing newer claim');
ok(!G.checkOwnMismatch(claimNew, claimMergedNew, 0), 'no claim mismatch when remote has latest claim');
ok(G.checkHostDrift(claimMergeA, Object.assign({}, G.cloneState(claimMergeA), { claiming: false })), 'host drift on claiming flag');
ok(!G.checkHostDrift(claimMergeA, Object.assign({}, G.cloneState(claimMergeA), { claims: claimMergeB.claims })), 'claims not host authoritative');

/* ============ 规则：不把结果写入 state ============ */
const keys = Object.keys(v);
ok(keys.indexOf('result') < 0 && keys.indexOf('truth') < 0 && keys.indexOf('culprit') < 0, 'votes state has no result/truth');

console.log('test-core: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
