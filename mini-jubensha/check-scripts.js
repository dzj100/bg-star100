#!/usr/bin/env node
/**
 * 迷你剧本杀 · 剧本质量校验
 *
 * 用法：
 *   node mini-jubensha/check-scripts.js                 # 校验全部剧本（结构错误 + 质量提醒）
 *   node mini-jubensha/check-scripts.js thirteenth-floor
 *   node mini-jubensha/check-scripts.js thirteenth-floor --strict
 *   node mini-jubensha/check-scripts.js --json
 *
 * 参数：
 *   <scriptId...>      只校验指定剧本 id
 *   --strict           新本/重写本的严格标准：时间线完整、线索 ≤80 字、每条推理链至少 1 条线索支撑、
 *                      deal 本每人每轮 1~3 条（新本建议 2~3 条）等
 *   --max-clue-len=N   线索正文长度上限，默认 80
 *   --json             输出 JSON，便于接入其他脚本
 */
'use strict';

const SCRIPTS = require('./scripts-data.js');
const G = require('./game.js');

const argv = process.argv.slice(2);
let strict = false;
let json = false;
let maxClueLen = 80;
const ids = [];
for (const a of argv) {
  if (a === '--strict') strict = true;
  else if (a === '--json') json = true;
  else if (a.startsWith('--max-clue-len=')) {
    const n = Number(a.slice('--max-clue-len='.length));
    if (Number.isFinite(n) && n > 0) maxClueLen = n;
  } else if (a === '--help' || a === '-h') {
    console.log('用法: node mini-jubensha/check-scripts.js [scriptId...] [--strict] [--max-clue-len=80] [--json]');
    process.exit(0);
  } else if (a.startsWith('--')) {
    console.error('未知参数:', a);
    process.exit(2);
  } else {
    ids.push(a);
  }
}

const target = ids.length
  ? SCRIPTS.filter(function (s) { return ids.indexOf(s.id) >= 0; })
  : SCRIPTS;
const unknownIds = ids.filter(function (id) {
  return !SCRIPTS.some(function (s) { return s.id === id; });
});

/* ---------------- 文本工具 ---------------- */

function stripText(t) {
  return String(t || '').replace(/[\s，。、“”‘’；：！？（）()《》·—\-~～\d]/g, '');
}

function bigrams(t) {
  const s = stripText(t);
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

function sharedGramCount(a, b) {
  let n = 0;
  a.forEach(function (g) { if (b.has(g)) n++; });
  return n;
}

function coverage(g, corpus) {
  if (!g.size) return 0;
  return sharedGramCount(g, corpus) / g.size;
}

function toMinutes(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function firstTimeMinutes(text) {
  const m = String(text || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return toMinutes(m[1] + ':' + m[2]);
}

function parseDeathWindow(script) {
  const src = [script.story && script.story.incident, script.story && script.story.victim].join(' ');
  const m = src.match(/(\d{1,2}:\d{2})\s*[~～\-至到]\s*(\d{1,2}:\d{2})/);
  if (!m) return null;
  const a = toMinutes(m[1]);
  const b = toMinutes(m[2]);
  if (a === null || b === null) return null;
  return { text: m[1] + '~' + m[2], start: a, end: b };
}

/* ---------------- 单本校验 ---------------- */

function checkScript(s) {
  const errors = [];
  const warnings = [];
  const infos = [];
  const err = function (m) { errors.push(m); };
  const warn = function (m) { warnings.push(m); };
  const info = function (m) { infos.push(m); };

  const isStory = s.kind === 'story';
  const clues = s.clues || [];
  const roles = s.roles || [];
  const truth = s.truth || {};

  /* --- 基础结构 --- */
  if (!s.id || !s.title) err('缺少 id 或 title');
  if (!(s.players >= 3 && s.players <= 6)) err('players 需在 3~6，实际 ' + s.players);
  if (roles.length !== s.players) err('roles 数量(' + roles.length + ') != players(' + s.players + ')');
  if (!s.description) err('缺少 description');
  if (!s.story || !s.story.background) err('缺少 story.background');
  if (!s.source || !s.source.license) err('缺少 source.license');

  const roleIds = new Set();
  roles.forEach(function (r) {
    if (!r.id || roleIds.has(r.id)) err('角色 id 缺失或重复: ' + r.id);
    roleIds.add(r.id);
    if (!r.name || !r.profession || !r.background || !r.secret) err('角色字段不完整: ' + (r.id || '?'));
    if (!Array.isArray(r.knows) || !Array.isArray(r.goals)) err('角色缺少 knows/goals 数组: ' + (r.id || '?'));
  });

  if (isStory) {
    if (s.searchRounds !== 0) err('情感还原本 searchRounds 应为 0');
    if (clues.length !== 0) err('情感还原本不应包含线索');
    if (!truth.recap) err('情感还原本缺少 truth.recap');
  } else {
    if (!(s.searchRounds >= 1)) err('searchRounds 应 >= 1');
    if (!clues.length) err('推凶本缺少线索');
    if (!truth.recap) err('缺少 truth.recap');
    if (!Array.isArray(truth.chain) || truth.chain.length < 2) err('truth.chain 至少需要 2 条推理链');
    if (!truth.culpritId) err('缺少 truth.culpritId');
    else if (!roleIds.has(truth.culpritId)) err('truth.culpritId 未匹配到角色: ' + truth.culpritId);
    if (!s.voteQuestion) err('缺少 voteQuestion');
    if (![1, 2, 3, 4].includes(s.cluesPerPlayer)) err('cluesPerPlayer 应为 1~4，实际 ' + s.cluesPerPlayer);
    if (strict && s.searchMode === 'deal' && !(s.cluesPerPlayer >= 2 && s.cluesPerPlayer <= 3)) {
      err('严格模式要求 deal 本 cluesPerPlayer 在 2~3（当前 ' + s.cluesPerPlayer + '）');
    }
  }

  /* --- 线索结构 --- */
  const clueIds = new Set();
  const perRound = {};
  const locCount = {};
  const longClues = [];
  let missingLoc = 0;
  clues.forEach(function (c, idx) {
    const cid = c.id || ('#' + idx);
    if (!c.id || clueIds.has(c.id)) err('线索 id 缺失或重复: ' + cid);
    clueIds.add(c.id);
    if (!c.title || !c.text) err('线索内容不完整: ' + cid);
    if (!c.location) missingLoc++;
    else locCount[c.location] = (locCount[c.location] || 0) + 1;
    const r = Number(c.round);
    if (!(r >= 1 && r <= (s.searchRounds || 0))) err('线索轮次越界: ' + cid + ' round=' + c.round);
    perRound[r] = (perRound[r] || 0) + 1;
    const len = String(c.text || '').length;
    if (len > maxClueLen) longClues.push({ id: cid, len: len });
  });

  if (!isStory) {
    for (let r = 1; r <= s.searchRounds; r++) {
      if (!(perRound[r] > 0)) err('第 ' + r + ' 轮没有线索');
      if (s.searchMode === 'deal') {
        const expect = s.players * (s.cluesPerPlayer || 1);
        if ((perRound[r] || 0) !== expect) {
          err('第 ' + r + ' 轮线索数 ' + (perRound[r] || 0) + ' != players×cluesPerPlayer (' + expect + ')');
        }
      }
    }
  }

  /* --- 线索质量提醒 --- */
  if (missingLoc > 0) {
    if (strict) err(missingLoc + ' 条线索缺少 location');
    else warn(missingLoc + ' 条线索缺少 location');
  }
  if (longClues.length) {
    longClues.sort(function (a, b) { return b.len - a.len; });
    const sample = longClues.slice(0, 3).map(function (x) { return x.id + '(' + x.len + '字)'; }).join('、');
    const msg = longClues.length + ' 条线索正文超过 ' + maxClueLen + ' 字（最长 ' +
      longClues[0].len + ' 字，示例 ' + sample + '）';
    if (strict) err(msg);
    else warn(msg);
  }
  if (clues.length >= 3) {
    const locs = Object.keys(locCount);
    if (locs.length <= 1) {
      if (strict) err('所有线索都在同一地点，建议分散到多个可搜查地点');
      else warn('所有线索都在同一地点');
    } else {
      const top = locs.reduce(function (a, b) { return locCount[a] >= locCount[b] ? a : b; });
      if (locCount[top] / clues.length > 0.75) {
        warn('线索地点过于集中：' + top + ' 占 ' + locCount[top] + '/' + clues.length + ' 条');
      }
    }
  }
  // 近似重复线索
  const clueGrams = clues.map(function (c) { return { id: c.id, g: bigrams((c.title || '') + (c.text || '')) }; });
  for (let i = 0; i < clueGrams.length; i++) {
    for (let j = i + 1; j < clueGrams.length; j++) {
      const a = clueGrams[i].g;
      const b = clueGrams[j].g;
      if (a.size < 4 || b.size < 4) continue;
      const inter = sharedGramCount(a, b);
      const union = a.size + b.size - inter;
      if (union > 0 && inter / union >= 0.6) {
        warn('线索疑似重复: ' + clueGrams[i].id + ' 与 ' + clueGrams[j].id +
          '（文本相似度 ' + Math.round(inter / union * 100) + '%）');
      }
    }
  }

  /* --- 推理链支撑（启发式：中文二元组重合） --- */
  if (!isStory && Array.isArray(truth.chain)) {
    const roleCorpus = new Set();
    roles.forEach(function (r) {
      const g = bigrams([r.desc, r.now, r.background, r.secret, (r.knows || []).join(''), r.play].join(''));
      g.forEach(function (x) { roleCorpus.add(x); });
    });
    const cluesWithMeta = clues.map(function (c, idx) {
      return { id: c.id || ('#' + idx), g: bigrams((c.title || '') + (c.text || '')) };
    });
    truth.chain.forEach(function (item, i) {
      const label = '推理链 #' + (i + 1);
      const g = bigrams(item);
      if (g.size < 4) {
        warn(label + ' 过短，难以核查支撑: 「' + String(item).slice(0, 24) + '…」');
        return;
      }
      const supportClues = cluesWithMeta.filter(function (c) {
        return sharedGramCount(g, c.g) >= 3;
      });
      const roleHits = roles.filter(function (r) {
        const rg = bigrams([r.background, r.secret, (r.knows || []).join(''), r.play].join(''));
        return sharedGramCount(g, rg) >= 3;
      });
      if (!supportClues.length) {
        const msg = label + ' 未找到字面支撑的线索（角色信息支撑 ' + roleHits.length + ' 个）: 「' +
          String(item).slice(0, 28) + '…」';
        if (strict) err(msg);
        else warn(msg);
      } else if (supportClues.length === 1) {
        info(label + ' 仅 1 条线索支撑: ' + supportClues[0].id);
      }
    });
  }

  /* --- 时间线一致性 --- */
  const tl = Array.isArray(truth.timeline) ? truth.timeline : [];
  if (!isStory) {
    if (!tl.length) {
      const msg = '缺少 truth.timeline，无法校验时间线一致性';
      if (strict) err(msg);
      else warn(msg);
    } else {
      let prev = -1;
      let lastLabel = '';
      let unsorted = false;
      let dayOffset = 0;
      const badWho = [];
      tl.forEach(function (ev, i) {
        const label = '时间线 #' + (i + 1) + '(' + (ev.at || '?') + ')';
        const start = firstTimeMinutes(ev.at);
        if (start === null) {
          const msg = label + ' 无法解析时间 at=' + JSON.stringify(ev.at);
          if (strict) err(msg);
          else warn(msg);
        } else {
          let abs = start + dayOffset;
          if (abs < prev && start < 12 * 60 && prev >= 12 * 60) {
            dayOffset += 24 * 60;
            abs += 24 * 60;
          }
          if (abs < prev) unsorted = true;
          prev = Math.max(prev, abs);
          lastLabel = ev.at;
        }
        if (!ev.doing) err(label + ' 缺少 doing');
        if (!ev.who) {
          const msg = label + ' 缺少 who';
          if (strict) err(msg);
          else warn(msg);
        } else if (!roleIds.has(ev.who) && ev.who !== 'npc' && !/NPC|路人|旁白/i.test(ev.who)) {
          badWho.push(ev.who);
        }
        // 范围时间也检查起始时间是否存在
        const mRange = String(ev.at || '').match(/^(\d{1,2}:\d{2})\s*[-~～]\s*(\d{1,2}:\d{2})$/);
        if (mRange && (toMinutes(mRange[1]) === null || toMinutes(mRange[2]) === null)) {
          const msg = label + ' 时间范围格式异常';
          if (strict) err(msg);
          else warn(msg);
        }
      });
      if (unsorted) {
        const msg = 'truth.timeline 未按时间升序排列（检查 ' + lastLabel + ' 附近）';
        if (strict) err(msg);
        else warn(msg);
      }
      if (badWho.length) {
        info('时间线包含非角色行动者（视为 NPC）: ' + Array.from(new Set(badWho)).join('、'));
      }
      if (truth.culpritId && !tl.some(function (ev) { return ev.who === truth.culpritId; })) {
        const msg = '时间线中没有真凶角色(' + truth.culpritId + ')的行动';
        if (strict) err(msg);
        else warn(msg);
      }
      const win = parseDeathWindow(s);
      if (win) {
        const wraps = win.end <= win.start;
        const winEnd = wraps ? win.end + 24 * 60 : win.end;
        const inWin = tl.filter(function (ev) {
          const t = firstTimeMinutes(ev.at);
          if (t === null) return false;
          const abs = (wraps && t < win.start) ? t + 24 * 60 : t;
          return abs >= win.start - 5 && abs <= winEnd + 5;
        });
        if (!inWin.length) {
          const msg = '时间线未覆盖死亡时间窗口 ' + win.text;
          if (strict) err(msg);
          else warn(msg);
        } else if (truth.culpritId && !inWin.some(function (ev) { return ev.who === truth.culpritId; })) {
          info('死亡时间窗口 ' + win.text + ' 内没有真凶角色行动（确认是否由 NPC/意外造成）');
        }
      }
    }
  }

  /* --- 剧透与单角色本泄漏（Wall Test 启发式） --- */
  const culprit = roles.find(function (r) { return r.id === truth.culpritId; });
  const chainAll = !isStory && Array.isArray(truth.chain) ? bigrams(truth.chain.join('')) : null;
  roles.forEach(function (r) {
    const text = [r.background, r.secret, (r.knows || []).join(''), r.play].join('');
    const isCulprit = culprit && r.id === culprit.id;
    if (!isCulprit && /你是真凶|你就是凶手|你是凶手|真凶是|凶手是/.test(text)) {
      err('角色本可能直接剧透真凶: ' + r.id + ' 的文本出现断言式凶手表述');
    }
    if (chainAll && chainAll.size && !isCulprit) {
      const g = bigrams(text);
      const cov = coverage(chainAll, g);
      if (cov >= 0.55) {
        const msg = 'Wall Test 警告：角色 ' + r.id + ' 的文本单独覆盖了 ' +
          Math.round(cov * 100) + '% 的真相推理链，可能不经搜证即可破案';
        if (strict) err(msg);
        else warn(msg);
      }
    }
  });

  /* --- 确定性发牌模拟 --- */
  if (!isStory && s.searchMode === 'deal') {
    [1, 20261228].forEach(function (seed) {
      const state = {
        seed: seed,
        gameNo: 1,
        seats: Array.from({ length: s.players }, function (_, i) { return 'P' + i; })
      };
      for (let r = 1; r <= s.searchRounds; r++) {
        const hands = G.dealForRound(state, s, r);
        const hands2 = G.dealForRound(state, s, r);
        if (JSON.stringify(hands) !== JSON.stringify(hands2)) {
          err('发牌不确定：第 ' + r + ' 轮同 seed 结果不一致');
        }
        const flat = [];
        hands.forEach(function (hand, seat) {
          if (hand.length !== (s.cluesPerPlayer || 1)) {
            err('发牌数量异常：seed=' + seed + ' 第 ' + r + ' 轮座位 ' + seat +
              ' 获得 ' + hand.length + ' 条，应为 ' + s.cluesPerPlayer);
          }
          hand.forEach(function (id) { flat.push(id); });
        });
        const expectIds = G.roundClues(s, r).map(function (c) { return c.id; });
        const gotSorted = flat.slice().sort().join(',');
        const expSorted = expectIds.slice().sort().join(',');
        if (gotSorted !== expSorted) {
          err('发牌未完整覆盖第 ' + r + ' 轮线索：seed=' + seed);
        }
      }
    });
  }

  return {
    id: s.id,
    title: s.title,
    errors: errors,
    warnings: warnings,
    infos: infos,
    stats: {
      players: s.players,
      rounds: s.searchRounds,
      clues: clues.length,
      cluesPerPlayer: s.cluesPerPlayer,
      clueLocations: locCount
    }
  };
}

/* ---------------- 执行与输出 ---------------- */

const results = target.map(checkScript);
let totalErrors = 0;
let totalWarnings = 0;
results.forEach(function (r) {
  totalErrors += r.errors.length;
  totalWarnings += r.warnings.length;
});

if (json) {
  console.log(JSON.stringify({
    strict: strict,
    maxClueLen: maxClueLen,
    unknownIds: unknownIds,
    results: results,
    summary: { scripts: results.length, errors: totalErrors, warnings: totalWarnings }
  }, null, 2));
} else {
  results.forEach(function (r) {
    const hasIssue = r.errors.length || r.warnings.length;
    const mark = r.errors.length ? '✗' : (r.warnings.length ? '!' : '✓');
    console.log(mark + ' ' + r.id + ' 《' + (r.title || '') + '》' +
      ' [' + r.stats.players + '人 · ' + r.stats.rounds + '轮 · ' + r.stats.clues + '条线索' +
      (r.stats.cluesPerPlayer ? ' · 每人' + r.stats.cluesPerPlayer + '条' : '') + ']');
    r.errors.forEach(function (m) { console.log('    ERROR  ' + m); });
    r.warnings.forEach(function (m) { console.log('    WARN   ' + m); });
    if (hasIssue && r.infos.length && (strict || ids.length)) {
      r.infos.forEach(function (m) { console.log('    INFO   ' + m); });
    }
  });
  unknownIds.forEach(function (id) { console.log('✗ 未知剧本 id: ' + id); });
  console.log('');
  console.log('检查 ' + results.length + ' 个剧本：' + totalErrors + ' 个错误，' + totalWarnings + ' 个提醒' +
    (strict ? '（严格模式）' : ''));
  if (strict) console.log('严格模式标准：线索 ≤' + maxClueLen + ' 字、时间线完整有序并覆盖死亡时间、每条推理链有线索支撑、deal 本每人每轮 2~3 条。');
  process.exitCode = totalErrors > 0 || unknownIds.length > 0 ? 1 : 0;
}
