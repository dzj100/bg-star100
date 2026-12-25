/*
 * 谁是卧底 · 纯规则层（window.UCGame）
 * 不依赖 DOM / 网络；所有函数直接修改传入的 state（调用方负责克隆与乐观锁重试）。
 * 规则：平民/卧底/可选白板；轮流描述 → 投票淘汰 → 平票 PK → 直到一方达成胜利条件；多局累计积分。
 */
(function (root) {
  'use strict';

  const MIN_PLAYERS = 4;
  const MAX_PLAYERS = 10;
  const ROUND_OPTIONS = [3, 5, 7];
  const TURN_OPTIONS = [0, 30, 45, 60, 90];
  const CLUE_MAX_LEN = 40;
  const BLANK_ROLL_CHANCE = 1 / 3;
  const DEFAULT_CFG = { rounds: 5, blank: false, turnSeconds: 0, category: 'all' };

  const ROLE = { CIVILIAN: 'civilian', UNDERCOVER: 'undercover', BLANK: 'blank' };
  const ROLE_NAME = { civilian: '平民', undercover: '卧底', blank: '白板' };
  const WINNER_NAME = { civilian: '平民胜利', undercover: '卧底胜利' };

  function normCategory(v, lib) {
    if (v === 'all') return 'all';
    const cats = (lib || root.UC_WORDS || {}).categories || {};
    return Object.prototype.hasOwnProperty.call(cats, v) ? v : 'all';
  }

  function normalizeConfig(cfg, lib) {
    const c = cfg || {};
    return {
      rounds: ROUND_OPTIONS.indexOf(Number(c.rounds)) >= 0 ? Number(c.rounds) : DEFAULT_CFG.rounds,
      blank: !!c.blank,
      turnSeconds: TURN_OPTIONS.indexOf(Number(c.turnSeconds)) >= 0 ? Number(c.turnSeconds) : DEFAULT_CFG.turnSeconds,
      category: normCategory(c.category, lib)
    };
  }

  function newState(now) {
    return {
      rev: 0,
      closed: false,
      phase: 'waiting',
      hostSeat: 0,
      cfg: Object.assign({}, DEFAULT_CFG),
      round: 0,
      usedPairs: [],
      players: [],
      civWord: '',
      spyWord: '',
      pair: null,
      ready: {},
      cycle: 1,
      clues: [],
      log: [],
      turnOrder: [],
      turnIdx: 0,
      turnDeadline: null,
      vote: null,
      pk: null,
      lastVote: null,
      eliminated: [],
      roundResult: null,
      history: [],
      matchResult: null,
      createdAt: now || 0,
      updatedAt: now || 0
    };
  }

  function normalizeSeats(seats) {
    const out = [];
    const used = new Set();
    (seats || []).forEach(function (s, i) {
      if (!s || typeof s !== 'object') return;
      let idx = Number(s.seatIndex != null ? s.seatIndex : s.seat);
      if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_PLAYERS || used.has(idx)) idx = i;
      if (idx >= MAX_PLAYERS || used.has(idx)) return;
      used.add(idx);
      const name = String(s.name == null ? '' : s.name).trim().slice(0, 12) || ('玩家' + (out.length + 1));
      out.push({ seat: idx, name: name });
    });
    out.sort(function (a, b) { return a.seat - b.seat; });
    return out;
  }

  function allocationFor(n, blank) {
    const under = n >= 7 ? 2 : 1;
    const blankCount = blank && n >= 6 ? 1 : 0;
    const civ = Math.max(0, n - under - blankCount);
    return { civ: civ, under: under, blank: blankCount, hiddenBlank: !!(blank && n < 6) };
  }

  function rollAllocation(n, blank, rng) {
    const alloc = allocationFor(n, blank);
    if (alloc.hiddenBlank) {
      const r = rng || Math.random;
      if (r() < BLANK_ROLL_CHANCE) {
        return { civ: alloc.civ, under: 0, blank: 1, hiddenBlank: true };
      }
    }
    return alloc;
  }

  function shuffle(arr, rng) {
    const r = rng || Math.random;
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pairCandidates(lib, category) {
    const words = lib || root.UC_WORDS || { pairs: [] };
    const all = words.pairs || [];
    const list = [];
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (!p || p.length < 2 || !p[0] || !p[1] || p[0] === p[1]) continue;
      if (category === 'all' || p[2] === category) list.push(i);
    }
    return { all: all, list: list };
  }

  function pickPair(lib, category, usedPairs, rng) {
    const r = rng || Math.random;
    const pc = pairCandidates(lib, category);
    const used = new Set(usedPairs || []);
    let pool = pc.list.filter(function (i) { return !used.has(i); });
    if (!pool.length) pool = pc.list;
    if (!pool.length) return null;
    const idx = pool[Math.floor(r() * pool.length)];
    const p = pc.all[idx];
    return { idx: idx, a: p[0], b: p[1], cat: p[2] || 'all' };
  }

  function activeSetOf(activeSeats) {
    if (!activeSeats) return null;
    const set = new Set();
    activeSeats.forEach(function (s) {
      if (s == null) return;
      const idx = typeof s === 'object' ? Number(s.seatIndex != null ? s.seatIndex : s.seat) : Number(s);
      if (Number.isInteger(idx)) set.add(idx);
    });
    return set;
  }

  function activeAlivePlayers(state, activeSeats) {
    const set = activeSetOf(activeSeats);
    return state.players.filter(function (p) {
      return p.alive && (!set || set.has(p.seat));
    });
  }

  function playerBySeat(state, seat) {
    for (let i = 0; i < state.players.length; i++) {
      if (state.players[i].seat === seat) return state.players[i];
    }
    return null;
  }

  function setDeadline(state, now) {
    const sec = Number(state.cfg.turnSeconds) || 0;
    state.turnDeadline = sec > 0 ? now + sec * 1000 : null;
  }

  function log(state, text, now, type) {
    state.log.push({ type: type || 'info', text: text, at: now || 0 });
    if (state.log.length > 120) state.log.splice(0, state.log.length - 120);
  }

  function startMatch(state, seats, lib, now, rng) {
    const active = normalizeSeats(seats);
    if (active.length < MIN_PLAYERS) return { ok: false, error: '至少需要 ' + MIN_PLAYERS + ' 名玩家' };
    if (active.length > MAX_PLAYERS) return { ok: false, error: '最多 ' + MAX_PLAYERS + ' 名玩家' };
    state.cfg = normalizeConfig(state.cfg, lib);
    state.phase = 'waiting';
    state.round = 0;
    state.usedPairs = [];
    state.history = [];
    state.matchResult = null;
    state.roundResult = null;
    state.eliminated = [];
    state.vote = null;
    state.pk = null;
    state.clues = [];
    state.log = [];
    state.players = active.map(function (s) {
      return { seat: s.seat, name: s.name, score: 0, role: '', word: '', alive: true };
    });
    return startRoundInternal(state, active, lib, now, rng);
  }

  function startNextRound(state, seats, lib, now, rng) {
    if (state.phase !== 'roundResult') return { ok: false, error: '当前不能开始下一局' };
    const active = normalizeSeats(seats);
    if (active.length < MIN_PLAYERS) return { ok: false, error: '人数不足（至少 ' + MIN_PLAYERS + ' 人）' };
    const bySeat = new Map(active.map(function (s) { return [s.seat, s]; }));
    const kept = [];
    state.players.forEach(function (p) {
      const s = bySeat.get(p.seat);
      if (s) kept.push({ seat: p.seat, name: s.name, score: p.score || 0, role: '', word: '', alive: true });
    });
    if (kept.length < MIN_PLAYERS) return { ok: false, error: '人数不足（至少 ' + MIN_PLAYERS + ' 人）' };
    state.players = kept;
    return startRoundInternal(state, active, lib, now, rng);
  }

  function startRoundInternal(state, active, lib, now, rng) {
    const r = rng || Math.random;
    const n = state.players.length;
    const alloc = rollAllocation(n, state.cfg.blank, r);
    const pair = pickPair(lib, state.cfg.category, state.usedPairs, r);
    if (!pair) return { ok: false, error: '词库为空，无法开局' };
    const flip = r() < 0.5;
    const civWord = flip ? pair.a : pair.b;
    const spyWord = flip ? pair.b : pair.a;
    const seats = shuffle(state.players.map(function (p) { return p.seat; }), r);
    const underSet = new Set(seats.slice(0, alloc.under));
    const blankSet = new Set(seats.slice(alloc.under, alloc.under + alloc.blank));

    state.players.forEach(function (p) {
      p.alive = true;
      if (underSet.has(p.seat)) { p.role = ROLE.UNDERCOVER; p.word = spyWord; }
      else if (blankSet.has(p.seat)) { p.role = ROLE.BLANK; p.word = ''; }
      else { p.role = ROLE.CIVILIAN; p.word = civWord; }
    });

    state.round += 1;
    state.usedPairs.push(pair.idx);
    if (state.usedPairs.length > 400) state.usedPairs = state.usedPairs.slice(-300);
    state.civWord = civWord;
    state.spyWord = spyWord;
    state.pair = { a: pair.a, b: pair.b, cat: pair.cat };
    state.ready = {};
    state.cycle = 1;
    state.clues = [];
    state.log = [];
    state.eliminated = [];
    state.vote = null;
    state.pk = null;
    state.lastVote = null;
    state.roundResult = null;
    state.turnOrder = shuffle(state.players.map(function (p) { return p.seat; }), r);
    state.turnIdx = 0;
    state.turnDeadline = null;
    state.phase = 'deal';
    state.roundStartedAt = now || 0;
    const shownUnder = alloc.hiddenBlank ? 1 : alloc.under;
    const shownBlank = alloc.hiddenBlank ? 0 : alloc.blank;
    log(state, '第 ' + state.round + ' 局开始：' + alloc.civ + ' 平民 · ' + shownUnder + ' 卧底' + (shownBlank ? ' · ' + shownBlank + ' 白板' : ''), now, 'start');
    return { ok: true };
  }

  function allReady(state, activeSeats) {
    if (state.phase !== 'deal' || !state.players.length) return false;
    const set = activeSetOf(activeSeats);
    var pending = 0;
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (set && !set.has(p.seat)) continue;
      if (!state.ready[p.seat]) pending++;
    }
    return pending === 0;
  }

  function readyCount(state, activeSeats) {
    const set = activeSetOf(activeSeats);
    let done = 0, total = 0;
    state.players.forEach(function (p) {
      if (set && !set.has(p.seat)) return;
      total++;
      if (state.ready[p.seat]) done++;
    });
    return { done: done, total: total };
  }

  function beginDescribe(state, now, activeSeats) {
    const alive = activeAlivePlayers(state, activeSeats);
    const aliveSeats = alive.map(function (p) { return p.seat; });
    const ordered = [];
    (state.turnOrder || []).forEach(function (s) {
      if (aliveSeats.indexOf(s) >= 0 && ordered.indexOf(s) < 0) ordered.push(s);
    });
    aliveSeats.forEach(function (s) {
      if (ordered.indexOf(s) < 0) ordered.push(s);
    });
    state.turnOrder = ordered;
    state.turnIdx = 0;
    state.phase = 'describe';
    state.turnDeadline = null;
    setDeadline(state, now);
    log(state, '第 1 轮描述开始', now, 'phase');
    if (!state.turnOrder.length) finishNoPlayers(state, now);
  }

  function finishNoPlayers(state, now) {
    // 极端情况：开局前全部离开；由房主解散即可，这里只做兜底
    state.phase = 'roundResult';
    state.roundResult = {
      round: state.round, winner: 'civilian', reason: '所有玩家均已离开', civWord: state.civWord,
      spyWord: state.spyWord, pair: state.pair, allocation: allocationFor(state.players.length, state.cfg.blank),
      players: state.players.map(function (p) { return { seat: p.seat, name: p.name, role: p.role, word: p.word, alive: false, score: p.score, gained: 0 }; }),
      clues: [], eliminated: [], log: state.log.slice(), at: now || 0
    };
    state.players.forEach(function (p) { p.alive = false; });
  }

  function markReady(state, seat, activeSeats, now) {
    if (state.phase !== 'deal') return { ok: false, error: '当前不在准备阶段' };
    const p = playerBySeat(state, seat);
    if (!p) return { ok: false, error: '你不在本局中' };
    state.ready[seat] = true;
    if (allReady(state, activeSeats)) {
      beginDescribe(state, now, activeSeats);
      return { ok: true, started: true };
    }
    return { ok: true, started: false };
  }

  function hostForceDescribe(state, activeSeats, now) {
    if (state.phase !== 'deal') return { ok: false, error: '当前不在准备阶段' };
    beginDescribe(state, now, activeSeats);
    return { ok: true };
  }

  function currentSpeaker(state) {
    if (state.phase === 'describe') {
      return state.turnIdx < state.turnOrder.length ? state.turnOrder[state.turnIdx] : null;
    }
    if (state.phase === 'pkDescribe' && state.pk) {
      return state.pk.turnIdx < state.pk.turnOrder.length ? state.pk.turnOrder[state.pk.turnIdx] : null;
    }
    return null;
  }

  function normText(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[\s,，。.!！?？、;；:："'“”‘’（）()【】\[\]~·\-—_]/g, '');
  }

  function validateClue(state, seat, raw) {
    const text = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    const chars = Array.from(text);
    if (!chars.length) return { ok: false, error: '请输入描述' };
    if (chars.length > CLUE_MAX_LEN) return { ok: false, error: '描述最多 ' + CLUE_MAX_LEN + ' 个字' };
    if (!normText(text)) return { ok: false, error: '描述不能只有符号' };
    const p = playerBySeat(state, seat);
    if (!p) return { ok: false, error: '你不在本局中' };
    const nt = normText(text);
    if (p.role === ROLE.BLANK) {
      if ((state.civWord && nt.indexOf(normText(state.civWord)) >= 0) || (state.spyWord && nt.indexOf(normText(state.spyWord)) >= 0)) {
        return { ok: false, error: '不能直接说出题目里的词' };
      }
    } else if (p.word && nt.indexOf(normText(p.word)) >= 0) {
      return { ok: false, error: '不能直接说出自己的词' };
    }
    for (let i = 0; i < state.clues.length; i++) {
      const c = state.clues[i];
      if (c.skipped) continue;
      if (normText(c.text) === nt) return { ok: false, error: '不能和其他人重复同样的描述' };
    }
    return { ok: true, text: text };
  }

  function submitClue(state, seat, raw, now, activeSeats) {
    if (state.phase !== 'describe' && state.phase !== 'pkDescribe') return { ok: false, error: '当前不在描述阶段' };
    const sp = currentSpeaker(state);
    const set = activeSetOf(activeSeats);
    if (sp == null) {
      // 当前发言者缺失（例如已离开）：直接推进
      advanceDescribe(state, now, activeSeats);
      return { ok: false, error: '已跳过当前玩家，请重试' };
    }
    if (sp !== seat) return { ok: false, error: '还没轮到你描述' };
    if (set && !set.has(seat)) return { ok: false, error: '你已离开房间' };
    const v = validateClue(state, seat, raw);
    if (!v.ok) return v;
    const p = playerBySeat(state, seat);
    state.clues.push({
      seat: seat, name: p.name, text: v.text, cycle: state.cycle,
      pk: state.phase === 'pkDescribe', at: now || 0
    });
    advanceDescribe(state, now, activeSeats);
    return { ok: true };
  }

  function skipTurn(state, reason, now, activeSeats) {
    if (state.phase !== 'describe' && state.phase !== 'pkDescribe') return { ok: false, error: '当前不在描述阶段' };
    const sp = currentSpeaker(state);
    if (sp == null) { advanceDescribe(state, now, activeSeats); return { ok: true }; }
    const p = playerBySeat(state, sp);
    const text = reason === 'timeout' ? '（超时未描述）' : reason === 'left' ? '（已离开）' : '（跳过）';
    const pk = state.phase === 'pkDescribe';
    state.clues.push({
      seat: sp, name: p ? p.name : ('#' + sp), text: text, cycle: state.cycle,
      pk: pk, skipped: true, at: now || 0
    });
    advanceDescribe(state, now, activeSeats);
    return { ok: true };
  }

  function advanceDescribe(state, now, activeSeats) {
    if (state.phase === 'describe') {
      state.turnIdx += 1;
      if (state.turnIdx >= state.turnOrder.length) {
        enterVote(state, 'normal', now, activeSeats);
      } else {
        setDeadline(state, now);
      }
      return;
    }
    if (state.phase === 'pkDescribe' && state.pk) {
      state.pk.turnIdx += 1;
      if (state.pk.turnIdx >= state.pk.turnOrder.length) {
        enterVote(state, 'pk', now, activeSeats);
      } else {
        setDeadline(state, now);
      }
    }
  }

  function eligibleVoters(state, activeSeats) {
    if (!state.vote) return [];
    const set = activeSetOf(activeSeats);
    const alive = state.players.filter(function (p) { return p.alive && (!set || set.has(p.seat)); });
    if (state.vote.kind === 'pk') {
      const cand = new Set(state.vote.candidates || []);
      return alive.filter(function (p) { return !cand.has(p.seat); }).map(function (p) { return p.seat; });
    }
    return alive.map(function (p) { return p.seat; });
  }

  function voteTargets(state, seat) {
    if (!state.vote) return [];
    if (state.vote.kind === 'pk') {
      return (state.vote.candidates || []).filter(function (s) {
        const p = playerBySeat(state, s);
        return p && p.alive;
      });
    }
    return state.players.filter(function (p) { return p.alive && p.seat !== seat; }).map(function (p) { return p.seat; });
  }

  function enterVote(state, kind, now, activeSeats) {
    const candidates = kind === 'pk' && state.pk ? state.pk.candidates.slice() : null;
    state.vote = {
      kind: kind,
      candidates: candidates,
      startedAt: now || 0,
      deadline: (Number(state.cfg.turnSeconds) || 0) > 0 ? now + state.cfg.turnSeconds * 1000 : null,
      votes: {}
    };
    state.phase = kind === 'pk' ? 'pkVote' : 'vote';
    state.turnDeadline = null;
    if (kind === 'normal') {
      log(state, '描述结束，开始投票', now, 'phase');
    } else {
      const names = (candidates || []).map(function (s) { const p = playerBySeat(state, s); return p ? p.name : ('#' + s); }).join('、');
      log(state, '平票 PK：' + names + ' 再描述一次，其余玩家投票', now, 'tie');
    }
    const eligible = eligibleVoters(state, activeSeats);
    if (!eligible.length) {
      noElimination(state, now, activeSeats, state.phase === 'pkVote' ? '无人可参与 PK 投票，本轮无人出局' : '无人可投票，本轮无人出局');
    }
  }

  function castVote(state, seat, target, now, activeSeats) {
    if (state.phase !== 'vote' && state.phase !== 'pkVote') return { ok: false, error: '当前不在投票阶段' };
    if (!state.vote) return { ok: false, error: '当前不在投票阶段' };
    if (state.vote.deadline && now > state.vote.deadline) return { ok: false, error: '投票已截止' };
    const eligible = eligibleVoters(state, activeSeats);
    if (eligible.indexOf(seat) < 0) return { ok: false, error: '你没有投票资格（可能已离开或处于 PK）' };
    const targets = voteTargets(state, seat);
    if (targets.indexOf(target) < 0) return { ok: false, error: '不能投票给该玩家' };
    state.vote.votes[seat] = { target: target, at: now || 0 };
    return { ok: true };
  }

  function tally(state, activeSeats) {
    const eligible = eligibleVoters(state, activeSeats);
    const counts = {};
    let voted = 0;
    if (state.vote) {
      eligible.forEach(function (seat) {
        const v = state.vote.votes && state.vote.votes[seat];
        if (!v) return;
        const targets = voteTargets(state, seat);
        if (targets.indexOf(v.target) < 0) return;
        counts[v.target] = (counts[v.target] || 0) + 1;
        voted++;
      });
    }
    let max = 0;
    Object.keys(counts).forEach(function (k) { if (counts[k] > max) max = counts[k]; });
    let top = [];
    if (max > 0) {
      Object.keys(counts).forEach(function (k) { if (counts[k] === max) top.push(Number(k)); });
      top.sort(function (a, b) { return a - b; });
    }
    return { eligible: eligible, voted: voted, counts: counts, max: max, top: top };
  }

  function allVoted(state, activeSeats) {
    if (state.phase !== 'vote' && state.phase !== 'pkVote') return false;
    const t = tally(state, activeSeats);
    return t.eligible.length > 0 && t.voted >= t.eligible.length;
  }

  function finalizeVote(state, now, activeSeats) {
    if (state.phase !== 'vote' && state.phase !== 'pkVote') return { ok: false, error: '当前不在投票阶段' };
    if (!state.vote) return { ok: false, error: '当前不在投票阶段' };
    const kind = state.vote.kind;
    const t = tally(state, activeSeats);
    const topNames = t.top.map(function (s) { const p = playerBySeat(state, s); return p ? p.name : ('#' + s); });
    const targetSeats = kind === 'pk'
      ? (state.vote.candidates || []).filter(function (s) {
        const p = playerBySeat(state, s);
        return p && p.alive;
      })
      : state.players.filter(function (p) { return p.alive; }).map(function (p) { return p.seat; });
    const votersByTarget = {};
    targetSeats.forEach(function (s) { votersByTarget[s] = []; });
    t.eligible.forEach(function (voterSeat) {
      const v = state.vote.votes && state.vote.votes[voterSeat];
      if (!v) return;
      if (voteTargets(state, voterSeat).indexOf(v.target) < 0) return;
      const targetSeat = Number(v.target);
      if (!votersByTarget[targetSeat]) {
        votersByTarget[targetSeat] = [];
        targetSeats.push(targetSeat);
      }
      votersByTarget[targetSeat].push(voterSeat);
    });
    state.lastVote = {
      kind: kind,
      round: state.round,
      cycle: state.cycle,
      counts: t.counts,
      top: t.top,
      voted: t.voted,
      eligible: t.eligible.length,
      targets: targetSeats,
      voters: votersByTarget,
      at: now || 0
    };

    if (t.top.length === 1) {
      const seat = t.top[0];
      const p = playerBySeat(state, seat);
      p.alive = false;
      state.eliminated.push({ seat: seat, name: p.name, role: p.role });
      log(state, p.name + ' 被淘汰，身份是「' + ROLE_NAME[p.role] + '」', now, 'elim');
      state.vote = null;
      state.pk = null;
      checkWinOrContinue(state, now, activeSeats);
      return { ok: true, eliminated: seat };
    }

    if (t.top.length > 1) {
      if (kind === 'normal') {
        const activePk = t.top.filter(function (s) {
          const p = playerBySeat(state, s);
          return p && p.alive;
        });
        const set = activeSetOf(activeSeats);
        const voters = state.players.filter(function (p) {
          return p.alive && activePk.indexOf(p.seat) < 0 && (!set || set.has(p.seat));
        });
        if (activePk.length > 1 && voters.length > 0) {
          state.pk = {
            candidates: activePk,
            turnOrder: activePk.slice(),
            turnIdx: 0,
            turnDeadline: null
          };
          state.vote = null;
          state.phase = 'pkDescribe';
          state.turnDeadline = null;
          setDeadline(state, now);
          log(state, '平票：' + topNames.join('、') + ' 进入 PK，各再描述一次', now, 'tie');
          return { ok: true, tie: true, pk: activePk };
        }
        state.vote = null;
        state.pk = null;
        noElimination(state, now, activeSeats, '平票且无人可裁决，本轮无人出局');
        return { ok: true, tie: true, noElimination: true };
      }
      state.vote = null;
      state.pk = null;
      noElimination(state, now, activeSeats, 'PK 再次平票，本轮无人出局');
      return { ok: true, tie: true, noElimination: true };
    }

    state.vote = null;
    state.pk = null;
    noElimination(state, now, activeSeats, '没有有效投票，本轮无人出局');
    return { ok: true, noElimination: true };
  }

  function hostFinalizeVote(state, now, activeSeats) {
    return finalizeVote(state, now, activeSeats);
  }

  function noElimination(state, now, activeSeats, msg) {
    log(state, msg, now, 'tie');
    state.vote = null;
    state.pk = null;
    nextCycle(state, now, activeSeats);
  }

  function nextCycle(state, now, activeSeats) {
    const alive = activeAlivePlayers(state, activeSeats);
    const aliveSeats = alive.length ? alive.map(function (p) { return p.seat; }) : state.players.filter(function (p) { return p.alive; }).map(function (p) { return p.seat; });
    const base = [];
    (state.turnOrder || []).forEach(function (s) {
      if (aliveSeats.indexOf(s) >= 0 && base.indexOf(s) < 0) base.push(s);
    });
    aliveSeats.forEach(function (s) {
      if (base.indexOf(s) < 0) base.push(s);
    });
    state.cycle += 1;
    state.vote = null;
    state.pk = null;
    state.turnOrder = rotate(base, (state.cycle - 1) % Math.max(1, base.length));
    state.turnIdx = 0;
    state.turnDeadline = null;
    state.phase = 'describe';
    setDeadline(state, now);
    log(state, '第 ' + state.cycle + ' 轮描述开始', now, 'phase');
    if (!state.turnOrder.length) finishNoPlayers(state, now);
  }

  function rotate(arr, k) {
    if (!arr.length) return [];
    const n = arr.length;
    const off = ((k % n) + n) % n;
    return arr.slice(off).concat(arr.slice(0, off));
  }

  function checkWinOrContinue(state, now, activeSeats) {
    const alive = state.players.filter(function (p) { return p.alive; });
    const underAlive = alive.filter(function (p) { return p.role === ROLE.UNDERCOVER; }).length;
    const blankAlive = alive.filter(function (p) { return p.role === ROLE.BLANK; }).length;
    const civAlive = alive.filter(function (p) { return p.role === ROLE.CIVILIAN; }).length;

    if (underAlive === 0 && blankAlive === 0) {
      finishRound(state, 'civilian', now, '卧底与白板全部出局');
      return;
    }
    if (underAlive > 0 && alive.length <= 3) {
      finishRound(state, 'undercover', now, '场上只剩 3 名玩家');
      return;
    }
    if (underAlive > 0 && underAlive >= civAlive) {
      finishRound(state, 'undercover', now, '卧底人数已追平或超过平民');
      return;
    }
    if (underAlive === 0 && blankAlive > 0 && (alive.length <= 3 || blankAlive >= civAlive)) {
      finishRound(state, 'undercover', now, '白板存活到最后');
      return;
    }
    nextCycle(state, now, activeSeats);
  }

  function finishRound(state, winner, now, reason) {
    const gains = state.players.map(function (p) {
      if (winner === 'civilian') return p.role === ROLE.CIVILIAN ? 1 : 0;
      if (p.role === ROLE.UNDERCOVER) return 3;
      if (p.role === ROLE.BLANK && p.alive) return 3;
      return 0;
    });
    state.players.forEach(function (p, i) {
      p.alive = p.alive;
      p.gained = gains[i];
      p.score = (p.score || 0) + gains[i];
    });
    log(state, (winner === 'civilian' ? '平民胜利' : '卧底胜利') + '：' + reason, now, 'end');
    const result = {
      round: state.round,
      winner: winner,
      reason: reason,
      civWord: state.civWord,
      spyWord: state.spyWord,
      pair: state.pair,
      allocation: allocationFor(state.players.length, state.cfg.blank),
      players: state.players.map(function (p, i) {
        return { seat: p.seat, name: p.name, role: p.role, word: p.word, alive: p.alive, score: p.score, gained: gains[i] };
      }),
      clues: state.clues.slice(),
      eliminated: state.eliminated.slice(),
      log: state.log.slice(),
      lastVote: state.lastVote ? JSON.parse(JSON.stringify(state.lastVote)) : null,
      at: now || 0
    };
    state.roundResult = result;
    state.history.push({
      round: result.round, winner: winner, reason: reason,
      civWord: state.civWord, spyWord: state.spyWord, pair: state.pair, at: now || 0
    });
    state.vote = null;
    state.pk = null;
    state.turnDeadline = null;
    if (state.round >= (Number(state.cfg.rounds) || DEFAULT_CFG.rounds)) {
      state.phase = 'matchEnd';
      state.matchResult = computeRanking(state.players);
    } else {
      state.phase = 'roundResult';
      state.matchResult = null;
    }
  }

  function computeRanking(players) {
    const sorted = (players || []).slice().sort(function (a, b) {
      if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
      return a.seat - b.seat;
    });
    let lastScore = null, lastRank = 0;
    return sorted.map(function (p, i) {
      const score = p.score || 0;
      const rank = score === lastScore ? lastRank : i + 1;
      lastScore = score;
      lastRank = rank;
      return { seat: p.seat, name: p.name, score: score, rank: rank };
    });
  }

  function updateConfig(state, patch, lib) {
    if (state.phase !== 'waiting') return { ok: false, error: '对局中不能修改设置' };
    const next = Object.assign({}, state.cfg, patch || {});
    state.cfg = normalizeConfig(next, lib);
    return { ok: true };
  }

  // 供 online.js 定时检查使用
  function autoNeeds(state, activeSeats, now, graceMs, allVotedGraceMs) {
    const g = graceMs == null ? 3000 : graceMs;
    const av = allVotedGraceMs == null ? 2500 : allVotedGraceMs;
    const set = activeSetOf(activeSeats);
    if (state.phase === 'deal') {
      return allReady(state, activeSeats) ? { type: 'ready' } : null;
    }
    if (state.phase === 'describe' || state.phase === 'pkDescribe') {
      const sp = currentSpeaker(state);
      if (sp == null) return { type: 'skip', seat: null };
      if (set && !set.has(sp)) return { type: 'skip', seat: sp, reason: 'left' };
      if (state.turnDeadline && now >= state.turnDeadline + g) return { type: 'skip', seat: sp, reason: 'timeout' };
      if (state.turnDeadline && now >= state.turnDeadline) return { type: 'skipHost', seat: sp, reason: 'timeout' };
      return null;
    }
    if (state.phase === 'vote' || state.phase === 'pkVote') {
      if (!state.vote) return null;
      const t = tally(state, activeSeats);
      if (t.eligible.length > 0 && t.voted >= t.eligible.length) {
        let lastAt = state.vote.startedAt || 0;
        Object.keys(state.vote.votes || {}).forEach(function (k) {
          const v = state.vote.votes[k];
          if (v && v.at > lastAt) lastAt = v.at;
        });
        return now >= lastAt + av ? { type: 'finalize' } : null;
      }
      if (state.vote.deadline && now >= state.vote.deadline + g) return { type: 'finalize' };
      if (state.vote.deadline && now >= state.vote.deadline) return { type: 'finalizeHost' };
      return null;
    }
    return null;
  }

  root.UCGame = {
    MIN_PLAYERS: MIN_PLAYERS,
    MAX_PLAYERS: MAX_PLAYERS,
    ROUND_OPTIONS: ROUND_OPTIONS,
    TURN_OPTIONS: TURN_OPTIONS,
    CLUE_MAX_LEN: CLUE_MAX_LEN,
    DEFAULT_CFG: DEFAULT_CFG,
    ROLE: ROLE,
    ROLE_NAME: ROLE_NAME,
    WINNER_NAME: WINNER_NAME,
    normalizeConfig: normalizeConfig,
    newState: newState,
    allocationFor: allocationFor,
    rollAllocation: rollAllocation,
    startMatch: startMatch,
    startNextRound: startNextRound,
    allReady: allReady,
    readyCount: readyCount,
    markReady: markReady,
    hostForceDescribe: hostForceDescribe,
    currentSpeaker: currentSpeaker,
    validateClue: validateClue,
    submitClue: submitClue,
    skipTurn: skipTurn,
    eligibleVoters: eligibleVoters,
    voteTargets: voteTargets,
    castVote: castVote,
    tally: tally,
    allVoted: allVoted,
    finalizeVote: finalizeVote,
    hostFinalizeVote: hostFinalizeVote,
    updateConfig: updateConfig,
    computeRanking: computeRanking,
    autoNeeds: autoNeeds,
    playerBySeat: playerBySeat,
    activeAlivePlayers: activeAlivePlayers,
    activeSetOf: activeSetOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
