/**
 * 贴我头上 · 端到端联机测试（Playwright / Chromium / 390x844 移动视口）
 *
 * 依赖：项目根 node_modules 里的 playwright
 * 运行：node stuck-on-me/test-e2e.js
 * 前置：node take-time/serve.js 在 8123 端口服务项目根
 *
 * 覆盖：
 *  A 着陆页 / 创建弹层 / 规则弹层 + 320·390·480 无横向溢出 + reduced-motion
 *  B 2 人全流程：建房 → 加入 → 改设置 → 开局 → 提问/回答 → 猜中(+2) → 最后机会 →
 *    猜错出局 → 局间结算 → 自动下一局 → 多局累计 → 终局排名 → 再来一局 →
 *    刷新重连(保留座位与卡架) → 成员离席人数不足 → 提前结束 → 回首页
 *  C 3 人生命模式：各自回答独立显示 → 猜错扣气球不出局 → 气球耗尽出局 →
 *    最后机会横幅 → 结算明细/奖项 → 房主结束整场(giveup)
 *  D 2 人线下语音模式：等待室切换模式 → 开局无输入框/无全桌回答按钮 → 直接猜词/跳过 →
 *    最后机会文案 → 结算无最少提问 → 第 2 局猜错出局 → 刷新恢复语音模式
 *
 * 使用真实 Supabase 共享房间表：昵称带随机后缀，结束后房主离开关闭房间。
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:8123/stuck-on-me/index.html';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEW = { width: 390, height: 844 };
const problems = [];
let shotSeq = 0;

function rand() { return String(Math.floor(Math.random() * 9000) + 1000); }

async function newClient(browser, tag, opts) {
  const o = opts || {};
  const ctx = await browser.newContext({
    viewport: o.viewport || VIEW,
    isMobile: true,
    hasTouch: true,
    reducedMotion: o.reducedMotion,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => problems.push({ tag, kind: 'pageerror', text: e.message }));
  page.on('console', m => {
    if (m.type() === 'error') problems.push({ tag, kind: 'console', text: m.text().slice(0, 300) });
  });
  page.on('dialog', d => d.accept());
  return { ctx, page, tag };
}

async function shot(page, name) {
  shotSeq += 1;
  const file = path.join(SHOTS, 'e2e-' + String(shotSeq).padStart(2, '0') + '-' + name + '.png');
  await page.screenshot({ path: file });
  return file;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function waitFor(fn, pred, label, timeout) {
  const t0 = Date.now();
  const limit = timeout || 30000;
  let last;
  while (Date.now() - t0 < limit) {
    try {
      last = await fn();
      if (pred(last)) return last;
    } catch (e) { last = e.message; }
    await sleep(160);
  }
  throw new Error('waitFor timeout: ' + label + ' (last=' + JSON.stringify(last).slice(0, 2400) + ')');
}

async function state(c) {
  return await c.page.evaluate(() => (window.SOR && SOR.getState()) || null);
}

function waitS(c, pred, label, timeout) {
  return waitFor(() => state(c), s => !!s && pred(s), (c.tag || '') + ' ' + label, timeout);
}

async function boot(browser, tag, opts) {
  const c = await newClient(browser, tag, opts);
  await c.page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await c.page.waitForSelector('.screen.landing', { timeout: 30000 });
  await c.page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 15000 });
  return c;
}

async function assertNoOverflow(page, label) {
  const m = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    win: window.innerWidth,
  }));
  assert(m.doc <= m.win + 1 && m.body <= m.win + 1, label + ' 出现横向溢出: ' + JSON.stringify(m));
}

async function createRoom(c, name, opts) {
  const p = c.page;
  await p.click('[data-act="open-create"]');
  await p.waitForSelector('#createName');
  await p.fill('#createName', name);
  await p.click('#sheetPanel [data-act="create-submit"]');
  await p.waitForSelector('.screen.waiting .room-code', { timeout: 30000 });
  const code = (await p.textContent('.screen.waiting .room-code')).trim();
  assert(/^\d{4}$/.test(code), '房间号异常: ' + code);
  return code;
}

async function joinRoom(c, code, name) {
  const p = c.page;
  await p.click('[data-act="open-join"]');
  await p.waitForSelector('#joinCode');
  await p.fill('#joinCode', code);
  await p.fill('#joinName', name);
  await p.click('#sheetPanel [data-act="join-submit"]');
  await p.waitForSelector('.screen.waiting', { timeout: 30000 });
}

async function hostStart(c) {
  const p = c.page;
  await p.waitForFunction(() => {
    const b = document.querySelector('[data-act="start-game"]');
    return b && !b.disabled;
  }, null, { timeout: 30000 });
  await p.click('[data-act="start-game"]');
  await p.waitForSelector('.screen.playing', { timeout: 30000 });
}

async function sendQuestion(c, text) {
  const p = c.page;
  await p.waitForSelector('#qInput', { timeout: 25000 });
  await p.fill('#qInput', text);
  await p.click('[data-act="send-question"]');
}

async function answer(c, value) {
  const p = c.page;
  const sel = '[data-act="answer"][data-v="' + value + '"]';
  await p.waitForSelector(sel, { timeout: 25000 });
  await p.click(sel);
}

async function guess(c, word) {
  const p = c.page;
  await p.waitForSelector('[data-act="open-guess"]', { timeout: 25000 });
  await p.click('[data-act="open-guess"]');
  await p.waitForSelector('[data-act="rack-tile"][data-w="' + word + '"]', { timeout: 15000 });
  await p.click('[data-act="rack-tile"][data-w="' + word + '"]');
  await p.waitForSelector('#sheetPanel [data-act="confirm-guess"]', { timeout: 15000 });
  await p.click('#sheetPanel [data-act="confirm-guess"]');
}

async function clickReady(c) {
  const p = c.page;
  const st = await state(c);
  if (st && st.ready && st.ready[await p.evaluate(() => SON.getSeat())] && st.ready[await p.evaluate(() => SON.getSeat())].on) return;
  await p.waitForSelector('[data-act="ready"]', { timeout: 25000 });
  await p.click('[data-act="ready"]');
}

async function leaveAndConfirm(c) {
  const p = c.page;
  await p.waitForSelector('[data-act="leave-room"]', { timeout: 20000 });
  await p.click('[data-act="leave-room"]');
  await p.waitForSelector('#sheetPanel [data-act="confirm-ok"]', { timeout: 15000 });
  await p.click('#sheetPanel [data-act="confirm-ok"]');
}

async function goHomeAndConfirm(c) {
  const p = c.page;
  await p.waitForSelector('[data-act="go-home"]', { timeout: 20000 });
  await p.click('[data-act="go-home"]');
  const ok = await p.$('#sheetPanel [data-act="confirm-ok"]');
  if (ok) await ok.click();
}

function wrongWordFor(st, seat) {
  const own = st.cards[String(seat)];
  const rack = st.racks[String(seat)] || [];
  for (const w of rack) {
    if (w !== own && w !== st.cards['0'] && w !== st.cards['1'] && w !== st.cards['2']) return w;
  }
  return rack.find(w => w !== own);
}

/* ---------------- 场景 A：着陆页 / 弹层 / 宽度 ---------------- */

async function scnLanding(browser) {
  const c = await boot(browser, 'A');
  const p = c.page;
  assert(/贴我头上/.test(await p.title()), '标题不含「贴我头上」');
  const txt = await p.evaluate(() => document.getElementById('app').innerText);
  ['创建房间', '加入房间', '规则', '@imStar100'].forEach(t => assert(txt.includes(t), '首页缺少: ' + t));
  await p.click('[data-act="open-rules"]');
  await p.waitForSelector('#modalPanel .rules-body', { timeout: 8000 });
  const rules = await p.evaluate(() => document.getElementById('modalPanel').innerText);
  ['提问', '回答', '猜', '气球', '最后机会', '线上文字', '线下语音'].forEach(t => assert(rules.includes(t), '规则缺少: ' + t));
  await shot(p, 'rules');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await assertNoOverflow(p, '390 landing');

  for (const w of [320, 480]) {
    const c2 = await boot(browser, 'A' + w, { viewport: { width: w, height: 780 } });
    await assertNoOverflow(c2.page, w + ' landing');
    await c2.page.click('[data-act="open-create"]');
    await c2.page.waitForSelector('#createName');
    await assertNoOverflow(c2.page, w + ' create sheet');
    await c2.page.keyboard.press('Escape');
    await c2.page.click('[data-act="open-rules"]');
    await c2.page.waitForSelector('#modalPanel .rules-body');
    await assertNoOverflow(c2.page, w + ' rules');
    await c2.ctx.close();
  }

  const c3 = await boot(browser, 'A-rm', { reducedMotion: 'reduce' });
  await c3.page.click('[data-act="open-create"]');
  await c3.page.waitForSelector('#createName');
  await c3.ctx.close();
  await c.ctx.close();

  // 根目录首页与联机大厅入口
  const root = await newClient(browser, 'A-root');
  await root.page.goto('http://localhost:8123/index.html', { waitUntil: 'domcontentloaded' });
  await root.page.waitForFunction(() => document.body.innerText.includes('贴我头上OL'), null, { timeout: 20000 });
  await root.page.goto('http://localhost:8123/rooms.html', { waitUntil: 'domcontentloaded' });
  await root.page.waitForSelector('[data-game="stuckonme-"]', { timeout: 20000 });
  await root.ctx.close();
}

/* ---------------- 场景 B：2 人全流程 ---------------- */

async function playBothSolve(c0, c1, roundNo) {
  const s0 = await state(c0);
  const own0 = s0.cards['0'];
  const own1 = s0.cards['1'];
  // seat0 提问
  await waitS(c0, s => s.turn && s.turn.seat === 0 && s.turn.step === 'ask' && s.round === roundNo, 'round' + roundNo + ' seat0 ask');
  await sendQuestion(c0, '第' + roundNo + '局：我是动物吗？');
  await waitS(c1, s => s.turn && s.turn.seat === 0 && s.turn.step === 'answer' && s.round === roundNo, 'round' + roundNo + ' seat0 answer step');
  await answer(c1, 'yes');
  await waitS(c0, s => s.answers && s.answers['1'] && s.answers['1'].n === s.turn.n && s.answers['1'].value === 'yes', 'seat1 answered yes');
  await c0.page.waitForSelector('.ans-pill.v-yes', { timeout: 15000 });
  // seat0 猜中
  await guess(c0, own0);
  await waitS(c1, s => s.solved && s.solved['0'], 'seat0 solved on p2');
  await waitS(c1, s => s.turn && s.turn.seat === 1 && s.turn.step === 'ask' && s.turn.lastChance === true, 'seat1 lastChance turn');
  await c1.page.waitForSelector('.lastchance-banner', { timeout: 15000 });
  // seat1 提问
  await sendQuestion(c1, '第' + roundNo + '局：我是水果吗？');
  await waitS(c0, s => s.turn && s.turn.seat === 1 && s.turn.step === 'answer', 'seat1 answer step');
  await answer(c0, 'sorta');
  await waitS(c1, s => s.answers && s.answers['0'] && s.answers['0'].n === s.turn.n && s.answers['0'].value === 'sorta', 'seat0 answered sorta');
  await c1.page.waitForSelector('.ans-pill.v-sorta', { timeout: 15000 });
  // seat1 猜中
  await guess(c1, own1);
  await waitS(c0, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === roundNo, 'round' + roundNo + ' roundend on p1');
  await waitS(c1, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === roundNo, 'round' + roundNo + ' roundend on p2');
}

async function scnTwoPlayers(browser) {
  const suffix = rand();
  const name1 = '阿山' + suffix;
  const name2 = '橙子' + suffix;
  const c1 = await boot(browser, 'B1');
  const c2 = await boot(browser, 'B2');

  const code = await createRoom(c1, name1);
  await joinRoom(c2, code, name2);
  await waitFor(() => c1.page.evaluate(() => { const v = SON.getRoomView(); return v && v.seats ? v.seats.length : 0; }), n => n === 2, 'host sees 2 seats');
  await c1.page.waitForFunction(() => {
    const b = document.querySelector('[data-act="start-game"]');
    return b && !b.disabled;
  }, null, { timeout: 20000 });
  await shot(c1.page, 'waiting-host');

  // 房主改设置，成员同步
  await c1.page.click('[data-act="set-rounds"][data-v="3"]');
  await c1.page.click('[data-act="set-turn"][data-v="45"]');
  await c1.page.click('[data-act="set-ask-mode"][data-v="text"]');
  await c1.page.selectOption('#packSelect', 'animals');
  await waitFor(() => c2.page.evaluate(() => { const v = SON.getRoomView(); return v && v.pending; }),
    p => p && p.rounds === 3 && p.turnTime === 45 && p.packId === 'animals' && p.lifeMode === false && p.askMode === 'text', 'member sees pending settings');
  await waitFor(() => c2.page.evaluate(() => (document.querySelector('.screen.waiting .settings-card') || {}).innerText || ''),
    t => t.includes('3 局') && t.includes('45 秒') && t.includes('动物王国'), 'member waiting screen reflects settings');

  // 开局
  await hostStart(c1);
  await c2.page.waitForSelector('.screen.playing', { timeout: 30000 });
  const st = await waitS(c1, s => s.phase === 'playing' && s.seatNames && s.seatNames.length === 2, 'playing state');

  // 发牌不变量
  assert(st.settings.rounds === 3 && st.settings.turnTime === 45 && st.settings.packId === 'animals' && !st.settings.lifeMode, 'settings 未按等候室应用: ' + JSON.stringify(st.settings));
  assert(st.seatNames[0] === name1 && st.seatNames[1] === name2, '座位顺序异常: ' + JSON.stringify(st.seatNames));
  assert(st.cards['0'] && st.cards['1'] && st.cards['0'] !== st.cards['1'], '秘密词异常: ' + JSON.stringify(st.cards));
  assert(st.racks['0'].length === 24 && st.racks['1'].length === 24, '卡牌架不是 24 张');
  assert(new Set(st.racks['0']).size === 24 && new Set(st.racks['1']).size === 24, '卡牌架有重复');
  assert(st.racks['0'].includes(st.cards['0']) && st.racks['1'].includes(st.cards['1']), '卡牌架不含自己的词');
  assert(st.turn.seat === 0 && st.turn.step === 'ask' && st.turn.lastChance === false, '初始回合异常: ' + JSON.stringify(st.turn));

  // 隐私：自己牌桌位不泄露自己的词
  const meSeatText = await c1.page.evaluate(() => (document.querySelector('.desk-seat.is-me') || {}).innerText || '');
  assert(!meSeatText.includes(st.cards['0']), '自己的额头词泄露在牌桌 DOM: ' + meSeatText);
  assert(meSeatText.includes('?') || meSeatText.includes('？'), '自己牌桌位未显示问号背面');
  // 别人的额头词可见
  const otherText = await c1.page.evaluate(() => {
    const seats = Array.from(document.querySelectorAll('.desk-seat'));
    return seats.map(s => s.innerText).join(' | ');
  });
  assert(otherText.includes(st.cards['1']), 'p1 端看不到 p2 的额头词');
  await shot(c1.page, 'playing-p1-ask');

  // ---- 第 1 局 ----
  await sendQuestion(c1, '我是动物吗？');
  await waitS(c2, s => s.turn && s.turn.seat === 0 && s.turn.step === 'answer' && s.turn.question === '我是动物吗？', 'p2 sees question');
  await c2.page.waitForSelector('.ans-btns [data-act="answer"]', { timeout: 15000 });
  const ansBtns = await c2.page.$$eval('.ans-btns [data-act="answer"]', els => els.map(e => e.getAttribute('data-v')));
  assert(ansBtns.length === 4 && ['yes', 'no', 'sorta', 'idk'].every(v => ansBtns.includes(v)), '回答按钮不完整: ' + JSON.stringify(ansBtns));
  await answer(c2, 'yes');
  await waitS(c1, s => s.answers && s.answers['1'] && s.answers['1'].value === 'yes', 'p1 sees p2 answer');
  await c1.page.waitForSelector('.ans-pill.v-yes', { timeout: 15000 });

  const own0 = st.cards['0'];
  await guess(c1, own0);
  await waitS(c1, s => s.solved && s.solved['0'], 'p1 solved');
  await waitS(c2, s => s.solved && s.solved['0'], 'p2 sees p1 solved');
  assert((await state(c1)).lastReveal && (await state(c1)).lastReveal.type === 'correct', '猜中未产生 correct lastReveal');
  await c1.page.waitForSelector('.reveal-card.is-correct', { timeout: 8000 }).catch(() => null);
  await shot(c1.page, 'playing-p1-solved');

  await waitS(c2, s => s.turn && s.turn.seat === 1 && s.turn.step === 'ask', 'p2 turn to ask');
  await c2.page.waitForSelector('.lastchance-banner', { timeout: 15000 });
  assert((await state(c2)).turn.lastChance === true, '只剩一名求解者时 lastChance 应为 true');

  await sendQuestion(c2, '我是水果吗？');
  await waitS(c1, s => s.turn && s.turn.seat === 1 && s.turn.step === 'answer', 'p1 sees p2 question step');
  // 已 solved 的 p1 仍可回答
  await answer(c1, 'sorta');
  await waitS(c2, s => s.answers && s.answers['0'] && s.answers['0'].value === 'sorta', 'p2 sees solved p1 answer');
  await c2.page.waitForSelector('.ans-pill.v-sorta', { timeout: 15000 });

  // p2 猜错 → 标准模式出局 → 无活跃求解者 → 局间结算
  const wrong2 = wrongWordFor(st, 1);
  await guess(c2, wrong2);
  await waitS(c1, s => s.phase === 'roundend' && s.roundResult, 'round1 roundend on p1');
  const r1 = (await state(c1)).roundResult;
  assert(r1.reason === 'clear', 'round1 reason 应为 clear: ' + r1.reason);
  assert(r1.crown === 0 && r1.awards.fastest === 0, 'round1 crown/fastest 应为 seat0: ' + JSON.stringify(r1.awards));
  assert(Array.isArray(r1.awards.fewest) && r1.awards.fewest.length === 1 && r1.awards.fewest[0] === 0, 'round1 fewest 应为 [0]: ' + JSON.stringify(r1.awards.fewest));
  const row0 = r1.rows.find(r => r.seat === 0);
  const row1 = r1.rows.find(r => r.seat === 1);
  assert(row0.status === 'solved' && row0.pts === 2, '首猜中应 +2: ' + JSON.stringify(row0));
  assert(row1.status === 'out' && row1.pts === 0, '猜错应出局且 0 分: ' + JSON.stringify(row1));
  const sAfterR1 = await state(c1);
  assert(sAfterR1.scores['0'] === 2 && sAfterR1.scores['1'] === 0, 'round1 累计分异常: ' + JSON.stringify(sAfterR1.scores));
  assert(sAfterR1.lastReveal && sAfterR1.lastReveal.type === 'wrong', '猜错未产生 wrong lastReveal');
  await c2.page.waitForSelector('.screen.roundend', { timeout: 15000 });
  await waitS(c2, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === 1, 'p2 roundend');
  // 结算页公开自己的词
  const resText2 = await c2.page.evaluate(() => document.getElementById('app').innerText);
  assert(resText2.includes(st.cards['1']), '结算页应公开自己的词');
  await assertNoOverflow(c1.page, '390 roundend');
  await shot(c1.page, 'roundend-p1');

  // 双方准备 → 自动进入第 2 局
  await clickReady(c1);
  await clickReady(c2);
  await waitS(c1, s => s.phase === 'playing' && s.round === 2, 'round2 auto start on p1');
  await waitS(c2, s => s.phase === 'playing' && s.round === 2, 'round2 auto start on p2');
  const s2 = await state(c1);
  assert(s2.history.length === 1 && s2.scores['0'] === 2, '第 2 局开局状态异常: ' + JSON.stringify(s2.scores));
  await c1.page.waitForSelector('.screen.playing', { timeout: 15000 });

  // ---- 第 2 局 ----
  await playBothSolve(c1, c2, 2);
  const r2 = (await state(c1)).roundResult;
  const r2row0 = r2.rows.find(r => r.seat === 0);
  const r2row1 = r2.rows.find(r => r.seat === 1);
  assert(r2row0.status === 'solved' && r2row0.pts === 2 && r2row1.status === 'solved' && r2row1.pts === 1, 'round2 极简计分异常: ' + JSON.stringify(r2.rows));
  assert(r2.awards.fastest === 0 && r2.crown === 0, 'round2 最快猜中应为 seat0');
  const sR2 = await state(c1);
  assert(sR2.scores['0'] === 4 && sR2.scores['1'] === 1, 'round2 累计分异常: ' + JSON.stringify(sR2.scores));

  // 准备 → 第 3 局
  await clickReady(c1);
  await clickReady(c2);
  await waitS(c2, s => s.phase === 'playing' && s.round === 3, 'round3 auto start on p2');

  // ---- 第 3 局 ----
  await playBothSolve(c1, c2, 3);
  const r3 = (await state(c1)).roundResult;
  const r3row0 = r3.rows.find(r => r.seat === 0);
  const r3row1 = r3.rows.find(r => r.seat === 1);
  assert(r3row0.pts === 2 && r3row1.pts === 1, 'round3 计分异常');
  const sR3 = await state(c1);
  assert(sR3.scores['0'] === 6 && sR3.scores['1'] === 2, 'round3 累计分异常: ' + JSON.stringify(sR3.scores));

  // 最后一局双方准备 → 自动终局
  await clickReady(c1);
  await clickReady(c2);
  await waitS(c1, s => s.phase === 'finished' && s.result === 'done', 'finished done on p1');
  await waitS(c2, s => s.phase === 'finished' && s.result === 'done', 'finished done on p2');
  await c1.page.waitForSelector('.screen.finished', { timeout: 15000 });
  await waitFor(() => c1.page.evaluate(() => document.getElementById('app').innerText), t => t.includes('推理大师') && t.includes(name1), 'finished shows champion');
  const finText = await c1.page.evaluate(() => document.getElementById('app').innerText);
  assert(finText.includes('第 1 局') && finText.includes('第 3 局'), '终局缺少每局回顾');
  const rankRows = await c1.page.$$eval('.rank-row', els => els.length);
  assert(rankRows === 2, '排名表行数异常: ' + rankRows);
  const histItems = await c1.page.$$eval('.hist-item', els => els.length);
  assert(histItems === 3, '每局回顾条数异常: ' + histItems);
  await assertNoOverflow(c1.page, '390 finished');
  await c1.page.waitForTimeout(450);
  await shot(c1.page, 'finished-p1');
  // 展开一局历史
  await c1.page.click('.hist-head');
  await c1.page.waitForTimeout(300);

  // 再来一局：双方 ready → 自动 restart，gameNo=2
  await clickReady(c1);
  await clickReady(c2);
  await waitS(c1, s => s.phase === 'playing' && s.gameNo === 2 && s.round === 1, 'rematch started on p1');
  const sRe = await state(c1);
  assert(sRe.scores['0'] === 0 && sRe.scores['1'] === 0 && sRe.history.length === 0, '再来一局未清零: ' + JSON.stringify({ sc: sRe.scores, h: sRe.history.length }));
  await c2.page.waitForSelector('.screen.playing', { timeout: 15000 });

  // 卡架翻倒 + 刷新重连
  const sNow = await state(c2);
  const flipWord = sNow.racks['1'].find(w => w !== sNow.cards['1']);
  await c2.page.click('[data-act="rack-tile"][data-w="' + flipWord + '"]');
  await c2.page.waitForSelector('.rack-tile.is-down', { timeout: 10000 });
  await c2.page.reload({ waitUntil: 'domcontentloaded' });
  await c2.page.waitForSelector('.screen.playing', { timeout: 30000 });
  await waitFor(() => c2.page.evaluate(() => ({ seat: window.SON && SON.getSeat(), st: window.SOR && SOR.getState() })),
    r => r && r.seat === 1 && r.st && r.st.phase === 'playing' && r.st.gameNo === 2, 'p2 restored to seat 1 playing');
  const downCount = await c2.page.$$eval('.rack-tile.is-down', els => els.length);
  assert(downCount === 1, '刷新后卡架翻倒状态未保留: ' + downCount);

  // 成员离席 → 人数不足 → 房主端提前结束
  await leaveAndConfirm(c2);
  await c2.page.waitForSelector('.screen.landing', { timeout: 25000 });
  await waitS(c1, s => s.phase === 'finished' && s.result === 'giveup', 'p1 giveup after member left');
  await c1.page.waitForSelector('.screen.finished', { timeout: 20000 });
  const giveText = await c1.page.evaluate(() => document.getElementById('app').innerText);
  assert(giveText.includes('提前结束'), '提前结束文案缺失');

  // 房主回首页并关闭房间
  await goHomeAndConfirm(c1);
  await c1.page.waitForSelector('.screen.landing', { timeout: 25000 });

  await c1.ctx.close();
  await c2.ctx.close();
}

/* ---------------- 场景 C：3 人生命模式 + 最后机会 ---------------- */

async function scnThreeLife(browser) {
  const suffix = rand();
  const names = ['甲' + suffix, '乙' + suffix, '丙' + suffix];
  const c = [];
  c.push(await boot(browser, 'C1'));
  c.push(await boot(browser, 'C2'));
  c.push(await boot(browser, 'C3'));

  const code = await createRoom(c[0], names[0]);
  await joinRoom(c[1], code, names[1]);
  await joinRoom(c[2], code, names[2]);
  await waitFor(() => c[0].page.evaluate(() => { const v = SON.getRoomView(); return v && v.seats ? v.seats.length : 0; }), n => n === 3, 'host sees 3 seats');

  // 开启生命模式并切到线上文字
  await c[0].page.click('[data-act="toggle-life"]');
  await c[0].page.click('[data-act="set-ask-mode"][data-v="text"]');
  await waitFor(() => c[2].page.evaluate(() => { const v = SON.getRoomView(); return v && v.pending; }), p => p && p.lifeMode === true && p.askMode === 'text', 'member sees lifeMode on and text mode');

  await hostStart(c[0]);
  for (let i = 1; i < 3; i++) await c[i].page.waitForSelector('.screen.playing', { timeout: 30000 });
  let st = await waitS(c[0], s => s.phase === 'playing' && s.settings.lifeMode === true, '3p playing life mode');
  assert(st.seatNames.length === 3 && st.lives['0'] === 3 && st.lives['1'] === 3 && st.lives['2'] === 3, '生命初始化异常: ' + JSON.stringify(st.lives));
  const own = { 0: st.cards['0'], 1: st.cards['1'], 2: st.cards['2'] };

  // ---- 回合 1：seat0 提问，seat1/seat2 各自回答 ----
  await sendQuestion(c[0], '我是生物吗？');
  await waitS(c[1], s => s.turn.seat === 0 && s.turn.step === 'answer', 'c2 sees question');
  await waitS(c[2], s => s.turn.seat === 0 && s.turn.step === 'answer', 'c3 sees question');
  await answer(c[1], 'yes');
  await waitS(c[0], s => s.answers['1'] && s.answers['1'].value === 'yes' && s.answers['1'].n === s.turn.n, 'c1 sees seat1 yes');
  await answer(c[2], 'no');
  await waitS(c[0], s => s.answers['2'] && s.answers['2'].value === 'no' && s.answers['2'].n === s.turn.n, 'c1 sees seat2 no');
  await c[0].page.waitForSelector('.ans-pill.v-yes', { timeout: 10000 });
  await c[0].page.waitForSelector('.ans-pill.v-no', { timeout: 10000 });
  await shot(c[0].page, 'life3p-answers');

  // seat0 猜错 → 气球 3→2，不出局，轮到 seat1
  const wrong0 = wrongWordFor(st, 0);
  await guess(c[0], wrong0);
  await waitS(c[0], s => s.lives['0'] === 2 && !s.out['0'] && s.turn.seat === 1 && s.turn.step === 'ask', 'seat0 balloon 3->2');
  await waitS(c[1], s => s.lives['0'] === 2 && s.turn.seat === 1, 'c2 sees seat0 balloon 3->2');
  st = await state(c[0]);
  assert(st.lastReveal && st.lastReveal.type === 'wrong' && st.lastReveal.answer === own[0], '猜错揭示答案异常: ' + JSON.stringify(st.lastReveal));
  await c[0].page.waitForSelector('.reveal-card.is-wrong', { timeout: 8000 }).catch(() => null);

  // ---- 回合 2：seat1 猜错 → 气球 3→2 ----
  await sendQuestion(c[1], '我是物品吗？');
  await waitS(c[0], s => s.turn.seat === 1 && s.turn.step === 'answer', 'seat1 answer step');
  await answer(c[0], 'idk');
  await waitS(c[2], s => s.turn.seat === 1 && s.turn.step === 'answer', 'seat1 answer step on c3');
  await answer(c[2], 'yes');
  await waitS(c[1], s => s.answers['0'] && s.answers['0'].value === 'idk' && s.answers['2'] && s.answers['2'].value === 'yes', 'c2 sees both answers');
  const wrong1 = wrongWordFor(st, 1);
  await guess(c[1], wrong1);
  await waitS(c[0], s => s.lives['1'] === 2 && s.turn.seat === 2 && s.turn.step === 'ask', 'seat1 balloon 3->2');

  // ---- 回合 3：seat2 猜错 → 气球 3→2，回到 seat0 ----
  await sendQuestion(c[2], '我是大的吗？');
  await waitS(c[0], s => s.turn.seat === 2 && s.turn.step === 'answer', 'seat2 answer step');
  await answer(c[0], 'sorta');
  await waitS(c[1], s => s.turn.seat === 2 && s.turn.step === 'answer', 'seat2 answer step c2');
  await answer(c[1], 'no');
  await waitS(c[2], s => s.answers['0'] && s.answers['0'].value === 'sorta' && s.answers['1'] && s.answers['1'].value === 'no', 'c3 sees both');
  const wrong2 = wrongWordFor(st, 2);
  await guess(c[2], wrong2);
  await waitS(c[0], s => s.lives['2'] === 2 && s.turn.seat === 0 && s.turn.step === 'ask' && s.turn.lastChance === false, 'seat2 balloon 3->2, back to seat0');
  assert((await state(c[0])).out['0'] === undefined && (await state(c[0])).out['2'] === undefined, '生命模式下不应提前出局');

  // ---- 回合 4：seat0 猜中 → 轮到 seat1，仍非最后机会 ----
  await sendQuestion(c[0], '我是动物吗？');
  await waitS(c[1], s => s.turn.seat === 0 && s.turn.step === 'answer', 'seat0 q2 answer step');
  await answer(c[1], 'yes');
  await waitS(c[0], s => s.answers['1'] && s.answers['1'].value === 'yes' && s.answers['1'].n === s.turn.n, 'seat0 sees seat1 yes');
  await guess(c[0], own[0]);
  await waitS(c[0], s => s.solved['0'] && s.turn.seat === 1 && s.turn.step === 'ask' && s.turn.lastChance === false, 'seat0 solved, seat1 turn');
  const noBanner = await c[0].page.$('.lastchance-banner');
  assert(!noBanner, '仍有两名求解者不应显示最后机会横幅');

  // ---- 回合 5：seat1 猜中 → seat2 成为最后机会者 ----
  await sendQuestion(c[1], '我是用的吗？');
  await waitS(c[0], s => s.turn.seat === 1 && s.turn.step === 'answer', 'seat1 q2 answer step');
  await answer(c[0], 'yes');
  await waitS(c[2], s => s.turn.seat === 1 && s.turn.step === 'answer', 'seat1 q2 c3');
  await answer(c[2], 'sorta');
  await waitS(c[1], s => s.answers['0'] && s.answers['0'].value === 'yes' && s.answers['2'] && s.answers['2'].value === 'sorta', 'c2 sees q2 answers');
  await guess(c[1], own[1]);
  await waitS(c[2], s => s.solved['1'] && s.turn.seat === 2 && s.turn.step === 'ask' && s.turn.lastChance === true, 'seat2 lastChance');
  await c[2].page.waitForSelector('.lastchance-banner', { timeout: 15000 });

  // ---- 回合 6：seat2 猜错 → 气球 2→1，仍轮到自己且仍是最后机会 ----
  await sendQuestion(c[2], '我是圆的吗？');
  await waitS(c[0], s => s.turn.seat === 2 && s.turn.step === 'answer', 'seat2 q2 answer step');
  await answer(c[0], 'no');
  await waitS(c[2], s => s.answers['0'] && s.answers['0'].value === 'no' && s.answers['0'].n === s.turn.n, 'c3 sees c1 no');
  const wrong2b = wrongWordFor(st, 2);
  await guess(c[2], wrong2b);
  await waitS(c[0], s => s.lives['2'] === 1 && !s.out['2'] && s.turn.seat === 2 && s.turn.step === 'ask' && s.turn.lastChance === true, 'seat2 balloon 2->1, still lastChance');

  // ---- 回合 7：seat2 再猜错 → 气球 1→0 出局 → 无活跃求解者 → 结算 ----
  await sendQuestion(c[2], '我是方的吗？');
  await waitS(c[0], s => s.turn.seat === 2 && s.turn.step === 'answer', 'seat2 q3 answer step');
  await answer(c[0], 'idk');
  await waitS(c[2], s => s.answers['0'] && s.answers['0'].value === 'idk' && s.answers['0'].n === s.turn.n, 'c3 sees c1 idk');
  const wrong2c = wrongWordFor(st, 2);
  await guess(c[2], wrong2c);
  await waitS(c[0], s => s.phase === 'roundend' && s.roundResult, '3p roundend');
  const r = (await state(c[0])).roundResult;
  assert(r.reason === 'clear', '3p 结算原因应为 clear: ' + r.reason);
  const rr0 = r.rows.find(x => x.seat === 0);
  const rr1 = r.rows.find(x => x.seat === 1);
  const rr2 = r.rows.find(x => x.seat === 2);
  assert(rr0.status === 'solved' && rr0.pts === 2, '3p seat0 应 solved +2: ' + JSON.stringify(rr0));
  assert(rr1.status === 'solved' && rr1.pts === 1, '3p seat1 应 solved +1: ' + JSON.stringify(rr1));
  assert(rr2.status === 'out' && rr2.pts === 0, '3p seat2 应 out 0 分: ' + JSON.stringify(rr2));
  assert(r.crown === 0 && r.awards.fastest === 0, '3p crown/fastest 应为 seat0');
  // 最少提问：seat0 提问 2 次，seat1 提问 2 次，seat2 提问 3 次 → 并列 [0,1]
  assert(JSON.stringify(r.awards.fewest) === JSON.stringify([0, 1]), '3p fewest 应为 [0,1]: ' + JSON.stringify(r.awards.fewest));
  const sEnd = await state(c[0]);
  assert(sEnd.scores['0'] === 2 && sEnd.scores['1'] === 1 && sEnd.scores['2'] === 0, '3p 累计分异常: ' + JSON.stringify(sEnd.scores));
  await c[1].page.waitForSelector('.screen.roundend', { timeout: 15000 });
  await c[2].page.waitForSelector('.screen.roundend', { timeout: 15000 });
  const roundText = await c[0].page.evaluate(() => document.getElementById('app').innerText);
  ['本局王冠', '最快猜测', '最少提问'].forEach(t => assert(roundText.includes(t), '结算页缺少奖项文案: ' + t));
  await shot(c[0].page, 'life3p-roundend');

  // 房主「结束整场」→ giveup
  await c[0].page.waitForSelector('[data-act="end-match"]', { timeout: 15000 });
  await c[0].page.click('[data-act="end-match"]');
  await c[0].page.waitForSelector('#sheetPanel [data-act="confirm-ok"]', { timeout: 10000 });
  await c[0].page.click('#sheetPanel [data-act="confirm-ok"]');
  await waitS(c[0], s => s.phase === 'finished' && s.result === 'giveup', '3p giveup finished');
  await waitS(c[1], s => s.phase === 'finished' && s.result === 'giveup', '3p giveup seen by c2');
  await c[2].page.waitForSelector('.screen.finished', { timeout: 15000 });
  const endText = await c[2].page.evaluate(() => document.getElementById('app').innerText);
  assert(endText.includes('提前结束'), '结束整场缺少提前结束文案');
  await shot(c[2].page, 'life3p-finished');

  // 房主关闭房间回首页
  await goHomeAndConfirm(c[0]);
  await c[0].page.waitForSelector('.screen.landing', { timeout: 25000 });
  await c[1].ctx.close();
  await c[2].ctx.close();
  await c[0].ctx.close();
}

/* ---------------- 场景 D：2 人线下语音模式 ---------------- */

async function scnVoiceMode(browser) {
  const suffix = rand();
  const name1 = '语音甲' + suffix;
  const name2 = '语音乙' + suffix;
  const c1 = await boot(browser, 'D1');
  const c2 = await boot(browser, 'D2');

  const code = await createRoom(c1, name1);
  await joinRoom(c2, code, name2);
  await waitFor(() => c1.page.evaluate(() => { const v = SON.getRoomView(); return v && v.seats ? v.seats.length : 0; }), n => n === 2, 'voice host sees 2 seats');

  // 默认线下语音；成员只读同步
  const initView = await c2.page.evaluate(() => SON.getRoomView());
  assert(initView && initView.pending && initView.pending.askMode === 'voice', '默认 askMode 应为 voice: ' + JSON.stringify(initView && initView.pending));
  const initWait = await c2.page.evaluate(() => document.querySelector('.screen.waiting').innerText);
  assert(initWait.includes('线下语音'), '默认等待室应显示线下语音: ' + initWait.slice(0, 400));

  // 房主切成线上文字再切回线下语音
  await c1.page.click('[data-act="set-ask-mode"][data-v="text"]');
  await waitFor(
    () => c2.page.evaluate(() => { const v = SON.getRoomView(); return v && v.pending; }),
    p => p && p.askMode === 'text',
    'member sees askMode text'
  );
  await waitFor(
    () => c2.page.evaluate(() => (document.querySelector('.screen.waiting') || {}).innerText || ''),
    t => t.includes('线上文字') && t.includes('平台无语音，提问用文字'),
    'member waiting screen reflects text mode'
  );
  await c1.page.click('[data-act="set-ask-mode"][data-v="voice"]');
  await waitFor(
    () => c2.page.evaluate(() => { const v = SON.getRoomView(); return v && v.pending; }),
    p => p && p.askMode === 'voice',
    'member sees askMode voice'
  );
  await waitFor(
    () => c2.page.evaluate(() => (document.querySelector('.screen.waiting') || {}).innerText || ''),
    t => t.includes('线下语音') && t.includes('口头提问和回答') && t.includes('系统只负责计时'),
    'member waiting screen reflects voice mode'
  );
  const hostVoicePressed = await c1.page.$eval('[data-act="set-ask-mode"][data-v="voice"]', el => el.getAttribute('aria-pressed'));
  assert(hostVoicePressed === 'true', '房主语音按钮未高亮: ' + hostVoicePressed);
  const hostWait = await c1.page.evaluate(() => document.querySelector('.screen.waiting').innerText);
  assert(hostWait.includes('提问模式') && hostWait.includes('线下语音'), '房主等待室缺少提问模式说明');
  assert(hostWait.includes('系统不记录问题和答案'), '房主等待室缺少语音模式说明: ' + hostWait.slice(0, 600));
  assert(hostWait.includes('口头提问和回答不经过系统'), '房主等待室提示未切换为语音文案');
  await c1.page.click('[data-act="set-rounds"][data-v="3"]');
  await waitFor(
    () => c2.page.evaluate(() => { const v = SON.getRoomView(); return v && v.pending; }),
    p => p && p.rounds === 3 && p.askMode === 'voice',
    'member sees rounds 3 in voice mode'
  );
  await shot(c1.page, 'waiting-voice-host');

  await hostStart(c1);
  await c2.page.waitForSelector('.screen.playing', { timeout: 30000 });
  const st = await waitS(c1, s => s.phase === 'playing' && s.settings && s.settings.askMode === 'voice', 'voice playing host');
  await waitS(c2, s => s.phase === 'playing' && s.settings && s.settings.askMode === 'voice', 'voice playing member');
  assert(st.turn && st.turn.seat === 0 && st.turn.step === 'ask' && st.turn.lastChance === false, '语音初始回合异常: ' + JSON.stringify(st.turn));
  assert(Object.keys(st.asks || {}).length === 0 && Object.keys(st.answers || {}).length === 0, '语音模式开局不应有 asks/answers');

  // 行动者：无输入框/快捷问题/回答按钮/「我问完了」，只有猜词与跳过
  await waitFor(
    () => c1.page.evaluate(() => (document.querySelector('.action-card') || {}).innerText || ''),
    t => t.includes('轮到你行动') && t.includes('线下语音') && t.includes('我猜是') && t.includes('跳过本回合'),
    'voice actor card'
  );
  assert(!(await c1.page.$('#qInput')), '语音模式不应渲染问题输入框');
  assert(!(await c1.page.$('[data-act="send-question"]')), '语音模式不应渲染发送问题按钮');
  assert(!(await c1.page.$('[data-act="answer"]')), '语音模式行动者不应渲染回答按钮');
  assert(!(await c1.page.$('.q-chips')), '语音模式不应渲染快捷问题');
  const actorText = await c1.page.evaluate(() => document.querySelector('.action-card').innerText);
  assert(!actorText.includes('我问完了'), '语音模式不应出现「我问完了」: ' + actorText);
  assert(await c1.page.$('[data-act="pass-turn"]'), '语音模式行动者缺少跳过按钮');
  const turnChip = await c1.page.evaluate(() => (document.querySelector('.tc-state') || {}).innerText || '');
  assert(turnChip.includes('线下行动中'), '语音模式回合状态文案异常: ' + turnChip);

  // 非行动者：等待口头提问，无回答按钮
  await waitFor(
    () => c2.page.evaluate(() => (document.querySelector('.action-card') || {}).innerText || ''),
    t => t.includes('等待 ' + name1 + ' 线下提问') && t.includes('直接口头回答') && t.includes('系统只负责计时'),
    'voice non-actor card'
  );
  assert(!(await c2.page.$('[data-act="answer"]')), '语音模式非行动者不应渲染回答按钮');
  assert(!(await c2.page.$('#qInput')), '语音模式非行动者不应渲染问题输入框');
  await assertNoOverflow(c1.page, '390 voice playing');
  await shot(c1.page, 'voice-actor');

  // ---- 第 1 局：seat0 直接猜中（无需提问），seat1 最后机会跳过 ----
  const own0 = st.cards['0'];
  await guess(c1, own0);
  await waitS(c1, s => s.solved && s.solved['0'] && s.turn && s.turn.seat === 1 && s.turn.lastChance === true, 'voice r1 seat0 solved');
  await waitS(c2, s => s.solved && s.solved['0'] && s.turn && s.turn.seat === 1 && s.turn.lastChance === true, 'voice r1 member sees solved');
  const sMid = await state(c1);
  assert(Object.keys(sMid.asks || {}).length === 0 && Object.keys(sMid.answers || {}).length === 0, '语音模式猜中后 asks/answers 应保持为空');
  assert(sMid.qCount['0'] === 0 && sMid.qCount['1'] === 0, '语音模式 qCount 应保持 0: ' + JSON.stringify(sMid.qCount));
  assert(sMid.acts['0'] && sMid.acts['0'].type === 'guess' && sMid.acts['0'].word === own0, '语音模式猜词未写入 acts: ' + JSON.stringify(sMid.acts));

  // 最后机会文案与角色视图
  await c2.page.waitForSelector('.lastchance-banner', { timeout: 15000 });
  const lcText = await c2.page.evaluate(() => document.querySelector('.lastchance-banner').innerText);
  assert(lcText.includes('最后机会') && lcText.includes(name2) && lcText.includes('还能再行动一次'), '语音最后机会横幅异常: ' + lcText);
  const actor2Text = await c2.page.evaluate(() => document.querySelector('.action-card').innerText);
  assert(actor2Text.includes('轮到你行动') && actor2Text.includes('最后机会回合'), '语音最后机会行动视图异常: ' + actor2Text.slice(0, 400));
  await waitFor(
    () => c1.page.evaluate(() => (document.querySelector('.action-card') || {}).innerText || ''),
    t => t.includes('你已猜中') && t.includes('本局继续在语音里帮大家回答'),
    'voice solved non-actor hint'
  );
  assert(!(await c1.page.$('[data-act="answer"]')), '语音模式已猜中玩家不应渲染回答按钮');

  await c2.page.click('[data-act="pass-turn"]');
  await waitS(c1, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === 1, 'voice r1 roundend host');
  await waitS(c2, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === 1, 'voice r1 roundend member');
  const r1 = (await state(c1)).roundResult;
  assert(Array.isArray(r1.awards.fewest) && r1.awards.fewest.length === 0, '语音模式 awards.fewest 应为空: ' + JSON.stringify(r1.awards));
  assert(r1.awards.fastest === 0 && r1.crown === 0, '语音模式最快猜测/王冠应为 seat0: ' + JSON.stringify(r1.awards));
  const r1row0 = r1.rows.find(r => r.seat === 0);
  const r1row1 = r1.rows.find(r => r.seat === 1);
  assert(r1row0.status === 'solved' && r1row0.pts === 2 && r1row0.questions === 0, '语音第 1 局 row0 异常: ' + JSON.stringify(r1row0));
  assert(r1row1.status === 'unsolved' && r1row1.pts === 0 && r1row1.questions === 0, '语音第 1 局 row1 异常: ' + JSON.stringify(r1row1));
  assert(r1.reason === 'lastChancePass', '语音第 1 局结束原因异常: ' + r1.reason);
  await c1.page.waitForSelector('.screen.roundend', { timeout: 15000 });
  await c2.page.waitForSelector('.screen.roundend', { timeout: 15000 });
  const roundTxt = await c1.page.evaluate(() => document.getElementById('app').innerText);
  assert(!roundTxt.includes('最少提问'), '语音模式结算页不应显示最少提问');
  assert(!roundTxt.includes('本局提问'), '语音模式结算页不应显示本局提问次数');
  assert(roundTxt.includes('本局王冠') && roundTxt.includes('最快猜测'), '语音模式结算页缺少奖项');
  assert(roundTxt.includes('线下语音'), '语音模式结算页缺少模式标识');
  const voiceRowCnt = (roundTxt.match(/线下语音模式/g) || []).length;
  assert(voiceRowCnt >= 2, '语音模式结算行文案异常: ' + voiceRowCnt);
  await assertNoOverflow(c1.page, '390 voice roundend');
  await shot(c1.page, 'voice-roundend');

  // ---- 第 2 局：seat0 猜错出局 → seat1 最后机会跳过 → 结算无奖项 ----
  await clickReady(c1);
  await clickReady(c2);
  await waitS(c1, s => s.phase === 'playing' && s.round === 2 && s.settings.askMode === 'voice', 'voice r2 host');
  await waitS(c2, s => s.phase === 'playing' && s.round === 2 && s.settings.askMode === 'voice', 'voice r2 member');
  const st2 = await state(c1);
  const wrong0 = wrongWordFor(st2, 0);
  await guess(c1, wrong0);
  await waitS(c1, s => s.out && s.out['0'] && s.turn && s.turn.seat === 1 && s.turn.lastChance === true, 'voice r2 out0');
  await waitS(c2, s => s.out && s.out['0'] && s.turn && s.turn.seat === 1 && s.turn.lastChance === true, 'voice r2 member out0');
  await c1.page.waitForSelector('.reveal-card.is-wrong', { timeout: 8000 }).catch(() => null);
  await waitFor(
    () => c1.page.evaluate(() => (document.querySelector('.action-card') || {}).innerText || ''),
    t => t.includes('你已爆炸') && t.includes('本局继续在语音里帮大家回答'),
    'voice out non-actor hint'
  );
  await c2.page.waitForSelector('.lastchance-banner', { timeout: 15000 });
  await c2.page.click('[data-act="pass-turn"]');
  await waitS(c1, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === 2, 'voice r2 roundend');
  await waitS(c2, s => s.phase === 'roundend' && s.roundResult && s.roundResult.round === 2, 'voice r2 roundend member');
  const r2 = (await state(c1)).roundResult;
  assert(Array.isArray(r2.awards.fewest) && r2.awards.fewest.length === 0, '语音第 2 局 fewest 应为空: ' + JSON.stringify(r2.awards));
  assert(r2.awards.fastest === null && r2.crown === null, '语音第 2 局无人猜中应为空奖项: ' + JSON.stringify(r2.awards));
  const r2row0 = r2.rows.find(r => r.seat === 0);
  const r2row1 = r2.rows.find(r => r.seat === 1);
  assert(r2row0.status === 'out' && r2row0.pts === 0 && r2row1.status === 'unsolved' && r2row1.pts === 0, '语音第 2 局结果异常: ' + JSON.stringify(r2.rows));
  const sEnd = await state(c1);
  assert(Object.keys(sEnd.asks || {}).length === 0 && Object.keys(sEnd.answers || {}).length === 0, '语音整场 asks/answers 应一直为空');
  assert(sEnd.qCount['0'] === 0 && sEnd.qCount['1'] === 0, '语音整场 qCount 应一直为 0');

  // 刷新恢复仍为语音模式
  await c2.page.reload({ waitUntil: 'domcontentloaded' });
  await c2.page.waitForSelector('.screen.roundend', { timeout: 30000 });
  await waitFor(
    () => c2.page.evaluate(() => ({ seat: window.SON && SON.getSeat(), st: window.SOR && SOR.getState() })),
    r => r && r.seat === 1 && r.st && r.st.phase === 'roundend' && r.st.round === 2 && r.st.settings && r.st.settings.askMode === 'voice',
    'member restored voice roundend'
  );

  // 房主结束整场并关闭房间
  await c1.page.waitForSelector('[data-act="end-match"]', { timeout: 15000 });
  await c1.page.click('[data-act="end-match"]');
  await c1.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]', { timeout: 10000 });
  await c1.page.click('#sheetPanel [data-act="confirm-ok"]');
  await waitS(c1, s => s.phase === 'finished' && s.result === 'giveup', 'voice giveup host');
  await waitS(c2, s => s.phase === 'finished' && s.result === 'giveup', 'voice giveup member');
  await goHomeAndConfirm(c1);
  await c1.page.waitForSelector('.screen.landing', { timeout: 25000 });

  await c1.ctx.close();
  await c2.ctx.close();
}

/* ---------------- 主流程 ---------------- */

(async () => {
  const browser = await chromium.launch();
  const only = process.argv[2] || 'all';
  const scenarios = [
    ['A', scnLanding],
    ['B', scnTwoPlayers],
    ['C', scnThreeLife],
    ['D', scnVoiceMode],
  ];
  let failed = false;
  for (const [name, fn] of scenarios) {
    if (only !== 'all' && only !== name) continue;
    const t0 = Date.now();
    try {
      await fn(browser);
      console.log('✓ 场景 ' + name + ' 通过 (' + Math.round((Date.now() - t0) / 1000) + 's)');
    } catch (e) {
      failed = true;
      console.error('✗ 场景 ' + name + ' 失败: ' + (e && e.stack || e));
    }
  }
  await browser.close();
  if (problems.length) {
    console.log('--- 页面错误汇总 ---');
    problems.slice(0, 20).forEach(p => console.log(p.tag + ' [' + p.kind + '] ' + p.text));
    failed = true;
  }
  if (failed) process.exit(1);
  console.log('✓ ALL E2E PASSED');
})().catch(e => { console.error('E2E FATAL', e); process.exit(1); });
