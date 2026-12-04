'use strict';
/* abraca 引擎测试：node abraca/test-core.js */
const AB = require('./game.js');
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.error('  ✗ ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + '  (got ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b) + ')'); }
function names(n) { const r = []; for (let i = 0; i < n; i++) r.push('P' + i); return r; }
function fill(n, x) { const a = new Array(n); for (let i = 0; i < n; i++) a[i] = x; return a; }
function ids(n) { const r = []; for (let i = 0; i < n; i++) r.push(i); return r; }

/* 构造受控状态（不走完整发牌，用于精确效果测试） */
function craft(N, seed) {
  const s = AB.newGame(names(N), seed || 1);
  s.playerCards = []; s.playerSecrets = [];
  for (let i = 0; i < N; i++) { s.playerCards.push([]); s.playerSecrets.push([]); }
  s.leftCards = []; s.secretCards = []; s.usedCards = [];
  s.hps = fill(N, 6); s.scores = fill(N, 0); s.addScores = fill(N, 0);
  s.state = 'WAIT_USE'; s.playerId = 0; s.finish = 0; s.winners = []; s.roundEnd = null;
  s.lastOp = { playerId: -1, type: 'NONE', card: -1, dice: 0, success: 0, lastHps: fill(N, 6) };
  return s;
}
/* 取某法术值的一个代表性 id（rank v 的 id 区间） */
function idOf(v) { const start = [0, 1, 3, 6, 10, 15, 21, 28][v]; return start; }

/* ---------- 1. 发牌 ---------- */
console.log('# 发牌');
for (const N of [2, 3, 4, 5]) {
  const s = AB.newGame(names(N), 42);
  let hands = 0; for (let i = 0; i < N; i++) { ok(s.playerCards[i].length === 5, N + '人 每人5张'); hands += s.playerCards[i].length; }
  const stash = { 2: 12, 3: 6, 4: 4, 5: 4 }[N];
  ok(s.secretCards.length === stash, N + '人 宝库=' + stash + '（实际' + s.secretCards.length + '）');
  ok(s.leftCards.length === 36 - hands - stash, N + '人 摸牌堆=' + (36 - hands - stash));
  const v = AB.validate(s); ok(v.ok, N + '人 不变量 ok ' + JSON.stringify(v.errs));
}

/* ---------- 2. 声明成功/出包 ---------- */
console.log('# 声明');
{
  const s = craft(3); s.playerCards[0] = [idOf(7), idOf(3)]; // 手里有药水(7)、猫头鹰(3)
  const t = AB.declare(s, 0, 7); // 真有 → 成功，回血
  ok(t.lastOp.success === 1 && t.lastOp.card === 7, '声明成功');
  ok(t.playerCards[0].length === 1, '成功消耗一张');
  ok(t.usedCards.length === 1 && AB.rankOf(t.usedCards[0]) === 7, '弃牌堆入账');
  ok(t.state === 'WAIT_GOON', '成功后进入连击');
}
{
  const s = craft(3); s.playerCards[0] = [idOf(3)]; s.hps[0] = 4;
  const t = AB.declare(s, 0, 7); // 没有药水 → 出包自扣1
  ok(t.lastOp.success === 0, '出包标记');
  ok(t.hps[0] === 3, '出包自扣1血');
  ok(t.usedCards.length === 0, '出包不消耗牌');
  ok(t.state === 'WAIT_DRAW', '出包后进入摸牌');
}

/* ---------- 3. 连击递增 ---------- */
console.log('# 连击');
{
  const s = craft(3); s.playerCards[0] = [idOf(7), idOf(3)]; // 药水+猫头鹰
  const t = AB.declare(s, 0, 7); // 打出药水(7)，进连击
  ok(AB.canDeclare(t, 0, 6) === false, '连击：低于上一张(6<7) 非法');
  ok(AB.canDeclare(t, 0, 7) === true, '连击：等于上一张 合法');
  ok(AB.canDeclare(t, 0, 5) === false, '连击：更低 非法');
}
{
  const s = craft(3); s.playerCards[0] = [idOf(7), idOf(3)]; // 药水+猫头鹰
  const t = AB.declare(s, 0, 7); // 打出药水(7) → 手里还剩猫头鹰 → 连击
  const u = AB.stop(t, 0);       // 停止→轮到 1，连击清零
  ok(u.playerId === 1 && u.state === 'WAIT_USE', '停止后轮转到下家');
  ok(AB.canDeclare(u, 1, 0) === true, '换人后不受上一张约束(可报最低值)');
}

/* ---------- 4. 停止补牌 ---------- */
console.log('# 补牌');
{
  const s = craft(3);
  s.playerCards[0] = [idOf(7), idOf(3)];   // 药水+猫头鹰
  s.leftCards = [1, 3, 10, 15, 21, 22];
  let t = AB.declare(s, 0, 7);             // 打出药水 → 剩1张 → 连击
  ok(t.playerCards[0].length === 1, '连击中剩1张');
  t = AB.stop(t, 0);                        // 补到5 + 轮转
  ok(t.playerCards[0].length === 5, '停止补到5张（实际' + t.playerCards[0].length + '）');
  ok(t.playerId === 1, '补牌后轮转');
}

/* ---------- 5. 各法术 ---------- */
console.log('# 法术');
{ // 幽灵：他人-1 自己+1
  const s = craft(3); s.playerCards[0] = [idOf(1), idOf(7)];
  s.hps = [4, 4, 4];
  const t = AB.declare(s, 0, 1);
  eq(t.hps, [5, 3, 3], '幽灵 自己+1 他人-1');
  ok(t.state === 'WAIT_GOON', '幽灵 无人死→继续');
}
{ // 魔药：自己+1 封顶6
  const s = craft(3); s.playerCards[0] = [idOf(7), idOf(6)]; s.hps[0] = 6;
  const t = AB.declare(s, 0, 7);
  ok(t.hps[0] === 6, '魔药 封顶6');
}
{ // 雷暴 3人：上下家各-1
  const s = craft(3); s.playerCards[0] = [idOf(4), idOf(7)]; s.hps = [6, 6, 6];
  const t = AB.declare(s, 0, 4);
  eq(t.hps, [6, 5, 5], '雷暴 左右各-1');
}
{ // 雷暴 2人：仅下家-1（只一侧）
  const s = craft(2); s.playerCards[0] = [idOf(4), idOf(7)]; s.hps = [6, 6];
  const t = AB.declare(s, 0, 4);
  eq(t.hps, [6, 5], '雷暴 2人仅一侧');
}
{ // 暴风雪 下家-1
  const s = craft(3); s.playerCards[0] = [idOf(5), idOf(7)]; s.hps = [6, 6, 6];
  const t = AB.declare(s, 0, 5);
  eq(t.hps, [6, 5, 6], '暴风雪 下家-1');
}
{ // 火球 上家-1
  const s = craft(3); s.playerCards[0] = [idOf(6), idOf(7)]; s.hps = [6, 6, 6];
  const t = AB.declare(s, 0, 6);
  eq(t.hps, [6, 6, 5], '火球 上家-1');
}
{ // 甜梦 掷骰回血
  const s = craft(3); s.playerCards[0] = [idOf(2), idOf(7)]; s.hps[0] = 2;
  let t = AB.declare(s, 0, 2);
  ok(t.state === 'WAIT_DICE' && t.lastOp.card === 2, '甜梦→掷骰');
  t = AB.rollDice(t, 0);
  ok(t.hps[0] >= 3 && t.hps[0] <= 5, '甜梦 回血1-3（HP=' + t.hps[0] + '）');
  ok(t.state === 'WAIT_GOON', '甜梦 掷骰后继续');
}
{ // 猫头鹰：从宝库随机取1张
  const s = craft(3); s.playerCards[0] = [idOf(3), idOf(7)];
  s.secretCards = [idOf(0), idOf(5), idOf(6)];
  let t = AB.declare(s, 0, 3);
  ok(t.state === 'WAIT_SEE', '猫头鹰→取秘密');
  const before = t.secretCards.length;
  t = AB.takeSecret(t, 0);
  ok(t.playerSecrets[0].length === 1, '猫头鹰 取到1张秘密');
  ok(t.secretCards.length === before - 1, '宝库减少1');
  ok(t.state === 'WAIT_GOON', '猫头鹰 取后继续');
}

/* ---------- 6. 巨龙 ---------- */
console.log('# 巨龙');
{ // 成功掷骰：他人-骰点
  const s = craft(3); s.playerCards[0] = [0, idOf(7)]; s.hps = [6, 6, 6]; // id0 是巨龙
  let t = AB.declare(s, 0, 0);
  ok(t.state === 'WAIT_DICE' && t.lastOp.success === 1, '巨龙(有牌)→掷骰');
  t = AB.rollDice(t, 0);
  const d = t.lastOp.dice;
  ok(d >= 1 && d <= 3, '巨龙骰点1-3');
  eq(t.hps, [6, 6 - d, 6 - d], '巨龙成功 他人-骰点');
}
{ // 失败掷骰：自己-骰点
  const s = craft(3); s.playerCards[0] = [idOf(7)]; s.hps = [6, 6, 6]; // 无巨龙
  let t = AB.declare(s, 0, 0);
  ok(t.lastOp.success === 0, '巨龙(无牌) success=0');
  t = AB.rollDice(t, 0);
  const d = t.lastOp.dice;
  ok(t.hps[0] === 6 - d, '巨龙失败 自己-骰点');
  ok(t.state === 'WAIT_DRAW', '巨龙失败存活→摸牌');
}
{ // 清手：手牌仅巨龙
  const s = craft(3); s.playerCards[0] = [0]; s.playerSecrets[0] = [idOf(5)];
  const t = AB.declare(s, 0, 0);
  eq(t.addScores, [3 + 1, 0, 0], '巨龙清手 +3(+秘密1)');
  ok(t.state === 'WAIT_SHUFFLE', '清手→本轮结束');
}

/* ---------- 7. 结算三情形 ---------- */
console.log('# 结算');
{ // a 清手胜：+3，其余0，秘密仅存活 +1
  const s = craft(3); s.playerCards[0] = [idOf(7)]; s.playerSecrets[0] = [idOf(1), idOf(2)];
  const t = AB.declare(s, 0, 7);
  ok(t.state === 'WAIT_SHUFFLE', '清手→WAIT_SHUFFLE');
  eq(t.addScores, [3 + 2, 0, 0], '清手 a：施法者 +3+秘密2，其余0');
  eq(t.scores, [5, 0, 0], '累计入 scores');
}
{ // b 击杀：击杀者+3，其他存活+1，死者0
  const s = craft(3); s.playerCards[0] = [idOf(6), idOf(7)]; s.hps = [6, 1, 6]; // 火球打上家=玩家2(下标2)？
  // 上家 = (0+3-1)%3 = 2；把玩家2设为1血
  s.hps = [6, 6, 1];
  const t = AB.declare(s, 0, 6); // 火球 → 玩家2 死
  ok(t.state === 'WAIT_SHUFFLE', '击杀→本轮结束');
  eq(t.addScores, [3, 1, 0], '击杀 b：击杀者+3、存活者+1、死者0');
  eq(t.hps[2], 0, '死者HP=0');
}
{ // c 自爆：出包致死 → 其他存活+1，自己0
  const s = craft(3); s.playerCards[0] = [idOf(3)]; s.hps = [1, 6, 6]; // 手里没药水，报7→出包
  const t = AB.declare(s, 0, 7);
  ok(t.state === 'WAIT_SHUFFLE', '自爆→本轮结束');
  eq(t.addScores, [0, 1, 1], '自爆 c：他人+1，自己0');
}
{ // 秘密加成仅存活：死者秘密作废
  const s = craft(3); s.playerCards[0] = [idOf(6), idOf(7)];
  s.hps = [6, 6, 1]; s.playerSecrets = [[], [], [idOf(1), idOf(2), idOf(3)]]; // 死者有3秘密
  const t = AB.declare(s, 0, 6); // 击杀玩家2
  eq(t.addScores, [3, 1, 0], '死者秘密作废（玩家2死了不给秘密分）');
}

/* ---------- 8. 胜负 & 下一轮 ---------- */
console.log('# 胜负/下一轮');
{
  const s = craft(3); s.scores = [7, 7, 0]; s.playerCards[0] = [idOf(7)]; // 清手+3→10
  const t = AB.declare(s, 0, 7);
  ok(t.finish === 1, '达到8分→finish');
  eq(t.winners, [0], '胜者=唯一最高');
  ok(t.scores[0] >= 8, '胜者分数>=8');
}
{
  const s = craft(3); s.scores = [4, 0, 0]; s.playerCards[0] = [idOf(7)];
  const t = AB.declare(s, 0, 7);
  ok(t.finish === 0 && t.state === 'WAIT_SHUFFLE', '未达8→不结束');
  const u = AB.nextRound(t);
  ok(u.round === t.round + 1, '下一轮 round+1');
  ok(u.playerId === (t.playerId + 1) % 3, '先手=终结者下家');
  eq(u.hps, [6, 6, 6], 'HP 重置');
  eq(u.addScores, [0, 0, 0], 'addScores 清零');
  ok(u.scores[0] === t.scores[0], '分数保留');
  for (let i = 0; i < 3; i++) ok(u.playerCards[i].length === 5, '重发 5 张');
  const v = AB.validate(u); ok(v.ok, '下一轮不变量 ok ' + JSON.stringify(v.errs));
}

/* ---------- 9. 全流程随机不变式 + 确定性 ---------- */
console.log('# 随机全流程');
function autoplay(seed, steps) {
  const N = 4; let s = AB.newGame(names(N), seed);
  for (let it = 0; it < steps && !s.finish; it++) {
    const pid = s.playerId;
    if (s.state === 'WAIT_SHUFFLE') { s = AB.nextRound(s); continue; }
    if (AB.canRoll(s, pid)) { s = AB.rollDice(s, pid); continue; }
    if (AB.canTake(s, pid)) { s = AB.takeSecret(s, pid); continue; }
    if (s.state === 'WAIT_USE' || s.state === 'WAIT_GOON') {
      const legal = AB.legalDeclares(s, pid);
      if (s.state === 'WAIT_GOON' && Math.random() < 0.35) { s = AB.stop(s, pid); continue; }
      if (legal.length) { s = AB.declare(s, pid, legal[(it * 7 + pid) % legal.length]); continue; }
      if (AB.canStop(s, pid)) { s = AB.stop(s, pid); continue; }
    }
    if (AB.canStop(s, pid)) { s = AB.stop(s, pid); continue; }
    break;
  }
  return s;
}
for (const seed of [1, 7, 123, 999]) {
  const a = autoplay(seed, 400);
  const v = AB.validate(a); ok(v.ok, 'seed ' + seed + ' 全流程不变量 ' + JSON.stringify(v.errs));
}
{
  // 确定性：同 seed + 同动作序列 → 同终局（用固定策略，不用 Math.random）
  function fixed(seed) {
    let s = AB.newGame(names(3), seed);
    for (let it = 0; it < 200 && !s.finish; it++) {
      const pid = s.playerId;
      if (s.state === 'WAIT_SHUFFLE') { s = AB.nextRound(s); continue; }
      if (AB.canRoll(s, pid)) { s = AB.rollDice(s, pid); continue; }
      if (AB.canTake(s, pid)) { s = AB.takeSecret(s, pid); continue; }
      const legal = AB.legalDeclares(s, pid);
      if (legal.length) { s = AB.declare(s, pid, legal[it % legal.length]); continue; }
      if (AB.canStop(s, pid)) { s = AB.stop(s, pid); continue; }
      break;
    }
    return s;
  }
  eq(fixed(2024), fixed(2024), '同 seed 同策略 → 同终局');
}

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
if (fail) process.exit(1);
