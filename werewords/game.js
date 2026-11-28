/**
 * game.js — 狼人真言 联机版纯规则层（window.WWG）
 *
 * 只做规则计算，不碰 DOM / 网络：
 *  - 发牌（1 先知；4~6 人 1 狼，7~10 人 2 狼；其余村民）
 *  - 随机村长、5 个候选词
 *  - 身份/咒语可见性
 *  - 猜对（狼人找先知） / 猜错（村民找狼人）两条投票路径
 *  - 平票、弃权、离席过滤与结算
 *
 * 共享状态约定（rooms.state）：
 *  {
 *    rev, phase: 'waiting'|'deal'|'discussion'|'voteSeer'|'voteWolf'|'result',
 *    round, players: [{ seat, name, role }], mayorSeat, seerSeat, wolfSeats,
 *    wordOptions, word, wordPickedAt, wordReveal,
 *    ready: { [seat]: true },
 *    dealStartedAt, discussionStartedAt, discussionDeadline,
 *    vote: { kind:'seer'|'wolf', startedAt, deadline, votes:{ [seat]: {target, at} } },
 *    result, resultAt, guess, startedAt, closed
 *  }
 */
(function (global) {
  'use strict';

  const ROLE = {
    SEER: '先知',
    WOLF: '狼人',
    VILLAGER: '村民',
  };

  const VOTE_MS = 30 * 1000;
  const DISCUSSION_MS = 4 * 60 * 1000;
  const MIN_PLAYERS = 4;
  const MAX_PLAYERS = 10;
  const WORD_OPTION_COUNT = 5;
  const FALLBACK_WORDS = ['苹果', '太阳', '大海', '月亮', '森林'];

  function shuffle(list) {
    const arr = Array.isArray(list) ? list.slice() : [];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function uniq(list) {
    return Array.from(new Set((list || []).filter(v => v !== undefined && v !== null)));
  }

  /** 与单机版一致：先知 1，狼人 1（4~6 人）/ 2（7~10 人），其余村民 */
  function generateRoles(playerCount) {
    const n = Math.max(1, Math.floor(Number(playerCount) || 0));
    const roles = [ROLE.SEER];
    const wolfCount = n <= 6 ? 1 : 2;
    for (let i = 0; i < wolfCount; i++) roles.push(ROLE.WOLF);
    while (roles.length < n) roles.push(ROLE.VILLAGER);
    return shuffle(roles.slice(0, n));
  }

  function pickWords(library, count) {
    const n = Math.max(1, Math.floor(Number(count) || WORD_OPTION_COUNT));
    const lib = Array.isArray(library) && library.length ? library : FALLBACK_WORDS;
    return shuffle(lib).slice(0, n);
  }

  function randomSeat(seats) {
    if (!Array.isArray(seats) || !seats.length) return null;
    return seats[Math.floor(Math.random() * seats.length)];
  }

  function seatNumber(value) {
    const n = Number(value);
    return Number.isInteger(n) ? n : null;
  }

  function roleOf(state, seat) {
    if (!state || !Array.isArray(state.players)) return null;
    const n = seatNumber(seat);
    if (n === null) return null;
    const p = state.players.find(x => x && seatNumber(x.seat) === n);
    return p ? p.role : null;
  }

  function playerOf(state, seat) {
    if (!state || !Array.isArray(state.players)) return null;
    const n = seatNumber(seat);
    if (n === null) return null;
    return state.players.find(x => x && seatNumber(x.seat) === n) || null;
  }

  function wolfSeatsOf(state) {
    if (!state || !Array.isArray(state.players)) return [];
    return state.players
      .filter(p => p && p.role === ROLE.WOLF)
      .map(p => seatNumber(p.seat))
      .filter(n => n !== null);
  }

  function seerSeatOf(state) {
    if (!state || !Array.isArray(state.players)) return null;
    const p = state.players.find(x => x && x.role === ROLE.SEER);
    return p ? seatNumber(p.seat) : null;
  }

  function isWolf(state, seat) {
    return roleOf(state, seat) === ROLE.WOLF;
  }

  function isSeer(state, seat) {
    return roleOf(state, seat) === ROLE.SEER;
  }

  /** 是否允许看到咒语（村长、先知、狼人；结算后所有人） */
  function canSeeWord(state, seat) {
    if (!state || !state.word) return false;
    if (state.phase === 'result' || state.wordReveal) return true;
    const n = seatNumber(seat);
    if (n === null) return false;
    if (n === seatNumber(state.mayorSeat)) return true;
    const role = roleOf(state, n);
    return role === ROLE.SEER || role === ROLE.WOLF;
  }

  /** 开始新一局：seats 为当前在座座位 [{ seatIndex, name }] */
  function startRound(state, seats, library, now) {
    const s = state || {};
    const at = Number(now) || Date.now();
    const raw = Array.isArray(seats) ? seats : [];
    const seen = Object.create(null);
    const list = [];
    raw.forEach(function (x) {
      if (!x) return;
      const n = seatNumber(x.seatIndex);
      if (n === null || n < 0 || n >= MAX_PLAYERS || seen[n]) return;
      seen[n] = true;
      list.push({ seatIndex: n, name: x.name || ('玩家' + (n + 1)) });
    });
    list.sort((a, b) => a.seatIndex - b.seatIndex);
    if (list.length < MIN_PLAYERS || list.length > MAX_PLAYERS) return false;

    const roles = generateRoles(list.length);
    const players = list.map((x, i) => ({
      seat: x.seatIndex,
      name: x.name || ('玩家' + (x.seatIndex + 1)),
      role: roles[i],
    }));
    const mayor = randomSeat(players.map(p => p.seat));

    s.phase = 'deal';
    s.round = (Number(s.round) || 0) + 1;
    s.players = players;
    s.mayorSeat = mayor;
    s.seerSeat = seerSeatOf(s);
    s.wolfSeats = wolfSeatsOf(s);
    s.wordOptions = pickWords(library, WORD_OPTION_COUNT);
    s.word = null;
    s.wordPickedAt = null;
    s.wordReveal = false;
    s.ready = {};
    s.dealStartedAt = at;
    s.discussionStartedAt = null;
    s.discussionDeadline = null;
    s.vote = null;
    s.result = null;
    s.resultAt = null;
    s.guess = null;
    s.closed = false;
    s.startedAt = at;
    return true;
  }

  /** 村长确认咒语：清空候选词，避免其他玩家从状态里直接读到 5 个选项 */
  function chooseWord(state, seat, word, now) {
    if (!state || state.phase !== 'deal') return false;
    if (seatNumber(seat) !== seatNumber(state.mayorSeat)) return false;
    if (state.word) return false;
    const text = String(word || '').trim();
    if (!text) return false;
    const options = Array.isArray(state.wordOptions) ? state.wordOptions : [];
    if (options.length && options.indexOf(text) < 0) return false;
    state.word = text;
    state.wordPickedAt = Number(now) || Date.now();
    state.wordOptions = [];
    return true;
  }

  /** 重抽村长（仅未选词阶段；角色不变，重新生成 5 个候选词） */
  function rerollMayor(state, library, now, activeSeats) {
    if (!state || state.phase !== 'deal') return false;
    if (state.word) return false;
    const active = activeWithRole(state, activeSeats);
    if (!active.length) return false;
    const mayor = seatNumber(state.mayorSeat);
    const pool = active.filter(seat => seat !== mayor);
    const next = randomSeat(pool.length ? pool : active);
    if (next === null) return false;
    state.mayorSeat = next;
    state.wordOptions = pickWords(library, WORD_OPTION_COUNT);
    state.dealStartedAt = Number(now) || Date.now();
    return true;
  }

  /** 进入讨论：4 分钟绝对截止时间 */
  function startDiscussion(state, now) {
    if (!state || state.phase !== 'deal') return false;
    if (!state.word) return false;
    const at = Number(now) || Date.now();
    state.phase = 'discussion';
    state.discussionStartedAt = at;
    state.discussionDeadline = at + DISCUSSION_MS;
    return true;
  }

  /** 进入投票：seer=猜对找先知；wolf=猜错/超时找狼人 */
  function enterVote(state, kind, now) {
    if (!state || state.phase !== 'discussion') return false;
    if (kind !== 'seer' && kind !== 'wolf') return false;
    if (!state.word) return false;
    const at = Number(now) || Date.now();
    state.phase = kind === 'seer' ? 'voteSeer' : 'voteWolf';
    state.guess = kind === 'seer' ? 'correct' : 'wrong';
    state.vote = {
      kind,
      startedAt: at,
      deadline: at + VOTE_MS,
      votes: Object.create(null),
    };
    state.wordReveal = kind === 'seer'; // 猜对后咒语公开；猜错/超时留到结算再公开
    state.result = null;
    return true;
  }

  function activeWithRole(state, activeSeats) {
    const raw = Array.isArray(activeSeats) ? activeSeats : [];
    const seen = Object.create(null);
    const out = [];
    raw.forEach(function (value) {
      const seat = seatNumber(value);
      if (seat === null || seen[seat]) return;
      if (roleOf(state, seat) === null) return;
      seen[seat] = true;
      out.push(seat);
    });
    return out;
  }

  /** 有投票资格的人：找先知=狼人；找狼人=非狼人 */
  function eligibleSeats(state, activeSeats, kind) {
    const active = activeWithRole(state, activeSeats);
    if (kind === 'seer') return active.filter(seat => isWolf(state, seat));
    if (kind === 'wolf') return active.filter(seat => !isWolf(state, seat));
    return [];
  }

  /** 某人的可投目标：找先知=非狼人；找狼人=除自己外所有在座玩家 */
  function targetableSeats(state, voterSeat, activeSeats, kind) {
    const active = activeWithRole(state, activeSeats);
    const voter = seatNumber(voterSeat);
    if (voter === null) return [];
    if (kind === 'seer') {
      if (!isWolf(state, voter)) return [];
      return active.filter(seat => !isWolf(state, seat));
    }
    if (kind === 'wolf') {
      if (isWolf(state, voter)) return [];
      return active.filter(seat => seat !== voter);
    }
    return [];
  }

  /**
   * 统计有效票：只统计「有资格且仍在座」的人，目标也必须在可投范围内。
   * 离席玩家的票自然作废；目标离席的票无效，视为未投。
   */
  function tallyVotes(state, activeSeats, kind) {
    const eligible = eligibleSeats(state, activeSeats, kind);
    const votes = (state && state.vote && state.vote.votes) || {};
    const deadline = state && state.vote ? Number(state.vote.deadline) : NaN;
    const counts = Object.create(null);
    let votedCount = 0;

    eligible.forEach(function (seat) {
      const v = votes[seat];
      if (!v || v.target === null || v.target === undefined || v.target === '') return;
      const target = Number(v.target);
      if (!Number.isInteger(target)) return;
      if (Number.isFinite(deadline)) {
        const at = Number(v.at);
        if (!Number.isFinite(at) || at > deadline) return;
      }
      const allowed = targetableSeats(state, seat, activeSeats, kind);
      if (allowed.indexOf(target) < 0) return;
      counts[target] = (counts[target] || 0) + 1;
      votedCount++;
    });

    let topCount = 0;
    Object.keys(counts).forEach(function (k) {
      if (counts[k] > topCount) topCount = counts[k];
    });
    const topSeats = topCount > 0
      ? Object.keys(counts).filter(k => counts[k] === topCount).map(Number).sort((a, b) => a - b)
      : [];

    return {
      kind,
      eligible,
      votedCount,
      counts,
      topCount,
      topSeats,
    };
  }

  /** 结算：返回 result 对象；不修改 state（由调用方写入） */
  function makeResult(state, activeSeats, tally, now) {
    if (state && state.result) return state.result;
    const kind = (tally && tally.kind) || (state && state.vote && state.vote.kind);
    const seer = seerSeatOf(state);
    const wolves = wolfSeatsOf(state);
    const at = Number(now) || Date.now();
    const base = {
      kind,
      at,
      word: state ? state.word : '',
      seerSeat: seer,
      wolfSeats: wolves,
      topSeats: (tally && tally.topSeats) || [],
      counts: (tally && tally.counts) || {},
      votedCount: (tally && tally.votedCount) || 0,
      eligibleCount: (tally && tally.eligible) ? tally.eligible.length : 0,
    };

    if (kind === 'seer') {
      const found = base.topSeats.indexOf(seer) >= 0;
      base.winner = found ? 'wolf' : 'village';
      base.reason = found ? 'seer-found' : 'seer-safe';
      // 狼人身份在找先知阶段已公开；先知只在被找到时公开
      base.revealedSeats = found ? uniq(wolves.concat([seer])) : wolves.slice();
      return base;
    }

    if (kind === 'wolf') {
      if (base.votedCount === 0) {
        base.winner = 'wolf';
        base.reason = 'no-votes';
        base.revealedSeats = [];
        return base;
      }
      const hit = base.topSeats.some(seat => isWolf(state, seat));
      base.winner = hit ? 'village' : 'wolf';
      base.reason = hit ? 'wolf-found' : 'wolf-missed';
      base.revealedSeats = base.topSeats.slice();
      return base;
    }

    base.winner = 'wolf';
    base.reason = 'abort';
    base.revealedSeats = [];
    return base;
  }

  /** 幂等结算：已有 result 或不在投票阶段时返回 false */
  function finalizeVote(state, activeSeats, tally, now) {
    if (!state) return false;
    if (state.result) return false;
    if (state.phase !== 'voteSeer' && state.phase !== 'voteWolf') return false;
    const at = Number(now) || Date.now();
    const result = makeResult(state, activeSeats, tally, at);
    if (!result) return false;
    state.result = result;
    state.phase = 'result';
    state.wordReveal = true;
    state.resultAt = at;
    return true;
  }

  function allReady(state, activeSeats) {
    if (!state || state.phase !== 'deal') return false;
    const active = activeWithRole(state, activeSeats);
    if (!active.length) return false;
    return active.every(seat => !!(state.ready && state.ready[seat]));
  }

  function canStartDiscussion(state, activeSeats) {
    return !!(state && state.phase === 'deal' && state.word && allReady(state, activeSeats));
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  const WWG = {
    ROLE,
    VOTE_MS,
    DISCUSSION_MS,
    MIN_PLAYERS,
    MAX_PLAYERS,
    WORD_OPTION_COUNT,
    FALLBACK_WORDS,
    shuffle,
    uniq,
    generateRoles,
    pickWords,
    roleOf,
    playerOf,
    wolfSeatsOf,
    seerSeatOf,
    isWolf,
    isSeer,
    canSeeWord,
    startRound,
    chooseWord,
    rerollMayor,
    startDiscussion,
    enterVote,
    activeWithRole,
    eligibleSeats,
    targetableSeats,
    tallyVotes,
    makeResult,
    finalizeVote,
    allReady,
    canStartDiscussion,
    formatClock,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WWG;
  global.WWG = WWG;
})(typeof window !== 'undefined' ? window : globalThis);
