/**
 * 迷你剧本杀 · 端到端联机测试（Playwright / Chromium / 390x844 移动视口）
 *
 * 依赖：项目根 node_modules 里的 playwright
 * 运行：node mini-jubensha/test-e2e.js
 * 前置：take-time/serve.js 在 8123 端口服务项目根（真实 Supabase）
 *
 * 覆盖：
 *  A 着陆页 + 规则弹层 + 320px 无横向溢出
 *  B 3 人本全流程：建房/加入/自动选本/读本/搜证本地翻牌零写请求/刷新恢复/
 *    讨论公开线索/第二轮/成员离席/投票/复盘/线索簿/角色一览/解散
 *  C 4 人多剧本切换 + 320px 对局界面 + 房主解散通知成员
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:8123/mini-jubensha/index.html';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEW = { width: 390, height: 844 };
const NARROW = { width: 320, height: 700 };
const problems = [];
const appLog = [];
let shotSeq = 0;
const suffix = String(Date.now()).slice(-4);

function randName(prefix) {
  return (prefix + suffix).slice(0, 12);
}

async function newClient(browser, tag, viewport) {
  const ctx = await browser.newContext({ viewport: viewport || VIEW, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const c = { ctx, page, tag, writes: [] };
  page.on('pageerror', e => problems.push({ tag, kind: 'pageerror', text: e.message }));
  page.on('console', m => {
    const t = m.text();
    if (/\[MMN\]|\[MMR\]/.test(t)) appLog.push(tag + ' ' + m.type() + ': ' + t.slice(0, 200));
    if (m.type() === 'error') problems.push({ tag, kind: 'console', text: t.slice(0, 300) });
  });
  page.on('response', r => {
    if (r.status() >= 400) problems.push({ tag, kind: 'http', text: r.status() + ' ' + r.url().slice(0, 160) });
  });
  page.on('request', r => {
    const m = r.method();
    if (m !== 'GET' && m !== 'OPTIONS' && m !== 'HEAD') c.writes.push(m + ' ' + r.url().slice(0, 120));
  });
  page.on('dialog', d => d.accept());
  return c;
}

async function shot(page, name) {
  shotSeq += 1;
  const file = path.join(SHOTS, 'e2e-' + String(shotSeq).padStart(2, '0') + '-' + name + '.png');
  await page.screenshot({ path: file });
  return file;
}

async function boot(c) {
  await c.page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await c.page.waitForSelector('.landing', { timeout: 25000 });
  await c.page.waitForFunction(() => {
    const b = document.getElementById('bootLoading');
    return !b || b.hidden;
  });
}

async function assertNoOverflow(page, label) {
  const m = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    win: window.innerWidth
  }));
  if (m.doc > m.win + 1 || m.body > m.win + 1) {
    throw new Error(label + ' 出现横向溢出: doc=' + m.doc + ' body=' + m.body + ' win=' + m.win);
  }
}

async function passLoginGate(p, nextSelector) {
  await p.waitForSelector('#mmName, #mmCode, #modalPanel [data-act="auth-guest"]', { timeout: 8000 });
  const guestBtn = await p.$('#modalPanel [data-act="auth-guest"]');
  if (guestBtn) {
    await guestBtn.click();
    await p.waitForSelector(nextSelector, { timeout: 8000 });
  }
}

async function createRoom(c, name, waitReady) {
  const p = c.page;
  await p.click('[data-act="open-create"]');
  await passLoginGate(p, '#mmName');
  await p.waitForSelector('#mmName', { timeout: 8000 });
  await p.fill('#mmName', name);
  await p.click('[data-act="create-submit"]');
  await p.waitForSelector('.waiting', { timeout: 25000 });
  const code = (await p.textContent('.code-big')).replace(/\s+/g, '');
  if (!/^\d{4}$/.test(code)) throw new Error('房间号异常: ' + code);
  return code;
}

async function joinRoom(c, code, name) {
  const p = c.page;
  await p.click('[data-act="open-join"]');
  await passLoginGate(p, '#mmCode');
  await p.waitForSelector('#mmCode', { timeout: 8000 });
  await p.fill('#mmCode', code);
  await p.fill('#mmName', name);
  await p.click('[data-act="join-submit"]');
  await p.waitForSelector('.waiting', { timeout: 25000 });
}

async function waitPhase(c, phase, timeout) {
  await c.page.waitForSelector('.game.phase-' + phase, { timeout: timeout || 30000 });
}

async function waitText(c, selector, text, timeout) {
  await c.page.waitForFunction(function (args) {
    const el = document.querySelector(args.sel);
    return el && el.textContent.indexOf(args.text) >= 0;
  }, { sel: selector, text: text }, { timeout: timeout || 30000 });
}

async function clickReady(c) {
  const p = c.page;
  const clicked = await p.evaluate(function () {
    const btn = document.querySelector('[data-act="ready"]:not([disabled])');
    if (!btn) return false;
    btn.click();
    return true;
  });
  if (!clicked) return;
  await p.waitForSelector('.btn.done', { timeout: 10000 });
}

async function waitWritesQuiet(clients, quietMs) {
  for (let i = 0; i < 6; i++) {
    const before = clients.reduce((a, c) => a + c.writes.length, 0);
    await clients[0].page.waitForTimeout(quietMs || 700);
    const after = clients.reduce((a, c) => a + c.writes.length, 0);
    if (after === before) return;
  }
}

async function flipAll(c) {
  const p = c.page;
  const ids = await p.evaluate(() => Array.from(document.querySelectorAll('.clue-card')).map(e => e.getAttribute('data-id')));
  for (const id of ids) {
    await p.click('.clue-card[data-id="' + id + '"]');
    await p.waitForSelector('.clue-card.flipped[data-id="' + id + '"]', { timeout: 5000 });
    const txt = await p.textContent('.clue-card.flipped[data-id="' + id + '"] .clue-text');
    if (!txt || !txt.trim()) throw new Error(c.tag + ' 线索 ' + id + ' 翻牌后无正文');
  }
  return ids;
}

async function waitCount(c, selector, count, timeout) {
  await c.page.waitForFunction(function (args) {
    return document.querySelectorAll(args.sel).length === args.n;
  }, { sel: selector, n: count }, { timeout: timeout || 30000 });
}

async function leaveAndConfirm(c) {
  const p = c.page;
  let el = await p.$('#app [data-act="leave-room"]');
  if (!el) {
    await p.click('#app [data-act="open-menu"]');
    await p.waitForSelector('#modalPanel [data-act="leave-room"]', { timeout: 8000 });
    el = await p.$('#modalPanel [data-act="leave-room"]');
  }
  await el.click();
  await p.waitForSelector('[data-act="confirm-leave"]', { timeout: 8000 });
  await p.click('[data-act="confirm-leave"]');
  await p.waitForSelector('.landing', { timeout: 25000 });
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function claimRole(c, roleId) {
  const p = c.page;
  await p.waitForSelector('.game.phase-claiming', { timeout: 30000 });
  await p.click('.claim-card[data-id="' + roleId + '"]:not([disabled])');
  await p.waitForSelector('.claim-card.mine[data-id="' + roleId + '"]', { timeout: 15000 });
}

async function claimAllRoles(clients) {
  const roleIds = await clients[0].page.evaluate(function () {
    return Array.from(document.querySelectorAll('.claim-card')).map(function (el) {
      return el.getAttribute('data-id');
    });
  });
  assert(roleIds.length === clients.length, '认领页角色数量应等于玩家数: ' + roleIds.length);
  for (let i = 0; i < clients.length; i++) {
    await claimRole(clients[i], roleIds[i]);
  }
  return roleIds;
}

async function hostStartReading(host, clients) {
  await host.page.waitForFunction(function () {
    const btn = document.querySelector('[data-act="start-reading"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await host.page.click('[data-act="start-reading"]');
  await Promise.all(clients.map(function (c) { return waitPhase(c, 'reading'); }));
}

const cleanup = [];
let failures = [];

async function scenarioA(browser) {
  const c = await newClient(browser, '窄屏首页', NARROW);
  cleanup.push(c);
  await boot(c);
  await assertNoOverflow(c.page, '首页 320px');
  const landingText = await c.page.textContent('.landing');
  assert(landingText.indexOf('迷你剧本杀') >= 0, '首页缺少标题');
  assert(landingText.indexOf('22 本短本') >= 0, '首页缺少剧本数量提示');
  assert(landingText.indexOf('停摆的钟表店') < 0 && landingText.indexOf('剧本架') < 0, '首页不应展示剧本架');
  assert(landingText.indexOf('创建房间') >= 0 && landingText.indexOf('加入房间') >= 0, '首页缺少建房/加房按钮');
  assert(landingText.indexOf('游客') >= 0, '首页应显示当前游客状态');
  await c.page.click('[data-act="open-create"]');
  await c.page.waitForSelector('#modalLayer:not([hidden]) #modalPanel [data-act="auth-guest"]', { timeout: 8000 });
  assert((await c.page.$$('#modalPanel #accUser')).length === 1, '未登录点击创建房间应先提示登录');
  await c.page.click('#modalPanel [data-act="auth-guest"]');
  await c.page.waitForSelector('#sheetLayer:not([hidden]) #mmName', { timeout: 8000 });
  await c.page.click('#sheetPanel [data-act="sheet-close"]');
  await c.page.waitForSelector('#sheetLayer[hidden]', { state: 'hidden' });
  await c.page.click('[data-act="show-rules"]');
  await c.page.waitForSelector('#modalLayer:not([hidden]) .modal-card');
  const modalText = await c.page.textContent('#modalPanel');
  assert(modalText.indexOf('搜证') >= 0 && modalText.indexOf('投票') >= 0, '规则弹层内容异常');
  await c.page.click('#modalPanel [data-act="modal-close"]');
  await c.page.waitForSelector('#modalLayer[hidden]', { state: 'hidden' });
  await shot(c.page, 'landing-320');

  const linkC = await newClient(browser, '邀请链接');
  cleanup.push(linkC);
  await linkC.page.goto(BASE + '?room=1234', { waitUntil: 'domcontentloaded' });
  await linkC.page.waitForSelector('.landing', { timeout: 25000 });
  await linkC.page.waitForSelector('#modalLayer:not([hidden]) #modalPanel [data-act="auth-guest"]', { timeout: 10000 });
  await linkC.page.click('#modalPanel [data-act="auth-guest"]');
  await linkC.page.waitForSelector('#sheetLayer:not([hidden]) #mmCode', { timeout: 10000 });
  assert((await linkC.page.inputValue('#mmCode')) === '1234', '邀请链接应自动填入房间号');
  await linkC.page.click('#sheetPanel [data-act="sheet-close"]');
  await linkC.page.waitForSelector('#sheetLayer[hidden]', { state: 'hidden' });
}

async function scenarioB(browser) {
  const host = await newClient(browser, '房主甲');
  const b = await newClient(browser, '乙');
  const d = await newClient(browser, '丙');
  cleanup.push(host, b, d);
  await Promise.all([boot(host), boot(b), boot(d)]);

  const hostName = randName('甲');
  const nameB = randName('乙');
  const nameD = randName('丙');

  const code = await createRoom(host, hostName);
  const inviteLine = await host.page.textContent('.room-card .invite-line .invite-url');
  assert(inviteLine.indexOf('?room=' + code) >= 0, '等待室应展示可直接复制的邀请链接: ' + inviteLine);
  assert((await host.page.textContent('.w-top [data-act="show-rules"]')).indexOf('规则') >= 0, '顶部按钮应为规则按钮');
  assert((await host.page.$$('.room-actions [data-act="copy-invite"]')).length === 1, '缺少复制链接按钮');
  assert((await host.page.$$('.room-actions [data-act="share-invite"]')).length === 1, '缺少分享邀请按钮');
  await joinRoom(b, code, nameB);
  await joinRoom(d, code, nameD);

  // 等待室：3 人自动匹配 3 人本《停摆的钟表店》
  await host.page.waitForSelector('.pick-card.active[data-id="stopped-clock"]', { timeout: 25000 });
  await host.page.waitForFunction(() => {
    const btn = document.querySelector('[data-act="start-game"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await b.page.waitForSelector('.pick-card.active[data-id="stopped-clock"]', { timeout: 25000 });
  assert((await b.page.$$('.seat.filled')).length === 3, '等待室应显示 3 个已入座玩家');
  assert((await b.page.$$('.seat.empty')).length === 0, '入座玩家不应展示空位占位符');
  assert((await b.page.textContent('.seat-grid')).indexOf('游客') >= 0, '游客席位应展示游客标记');
  assert((await b.page.textContent('.seat-grid')).indexOf('房主') >= 0, '房主席位应标注房主');
  assert((await b.page.$$('.seat-grid .seat-stat')).length === 3, '每个入座玩家都应展示战绩或游客标记');
  await shot(host.page, 'waiting-3p');

  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'claiming'), waitPhase(b, 'claiming'), waitPhase(d, 'claiming')]);
  const roleIds = await host.page.evaluate(() => Array.from(document.querySelectorAll('.claim-card')).map(e => e.getAttribute('data-id')));
  assert(roleIds.length === 3, '认领页应展示本局 3 个角色');
  assert(await host.page.$eval('[data-act="start-reading"]', el => el.disabled), '未全部认领前开始读本应禁用');
  await claimRole(host, roleIds[0]);
  await host.page.click('.claim-card.mine[data-id="' + roleIds[0] + '"]');
  await host.page.waitForFunction(function (id) {
    const el = document.querySelector('.claim-card[data-id="' + id + '"]');
    return el && !el.classList.contains('mine') && !el.disabled;
  }, roleIds[0], { timeout: 15000 });
  await host.page.waitForTimeout(350);
  await claimRole(host, roleIds[0]);
  assert(await host.page.$eval('[data-act="start-reading"]', el => el.disabled), '仍有角色未认领时不能开始读本');
  await claimRole(b, roleIds[1]);
  await claimRole(d, roleIds[2]);
  await hostStartReading(host, [host, b, d]);
  const hostRole = await host.page.textContent('.role-card.mine');
  assert(hostRole.indexOf('你的角色本') >= 0 && hostRole.indexOf('当晚经历') >= 0, '房主角色本渲染异常');
  const readText = await b.page.textContent('.game');
  assert(readText.indexOf('同场角色') >= 0, '读本页缺少同场角色');
  await shot(host.page, 'reading');

  // 乙、丙先 ready
  await clickReady(b);
  await clickReady(d);
  await waitText(host, '.ready-count', '2 / 3');
  await waitText(b, '.ready-count', '2 / 3');
  await waitText(d, '.ready-count', '2 / 3');
  await clickReady(host);
  await waitText(host, '.ready-count', '3 / 3');
  await waitText(b, '.ready-count', '3 / 3');
  await waitText(d, '.ready-count', '3 / 3');
  await b.page.waitForSelector('.btn.done', { timeout: 15000 });
  await waitText(host, '[data-act="advance"]', '进入搜证');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'search'), waitPhase(b, 'search'), waitPhase(d, 'search')]);
  await waitWritesQuiet([host, b, d], 700);

  // 顶部【读本】可回看角色本，再返回当前搜证阶段
  await b.page.click('.steps-strip [data-act="back-to-read"]');
  await b.page.waitForSelector('.role-card.mine', { timeout: 10000 });
  await waitText(b, '.action-bar [data-act="resume-phase"]', '返回当前阶段 · 搜证 1');
  assert((await b.page.$$('.search-card')).length === 0, '回看读本时不应继续显示搜证卡片');
  await b.page.click('.action-bar [data-act="resume-phase"]');
  await b.page.waitForSelector('.search-card', { timeout: 10000 });

  // 第一轮搜证：每人 1 张卡，本地翻牌，不产生写请求
  const beforeWrites = [host, b, d].map(c => c.writes.length);
  const idsHost = await flipAll(host);
  const hostTitle = await host.page.textContent('.clue-card.flipped .clue-title');
  const idsB = await flipAll(b);
  const bTitle = await b.page.textContent('.clue-card.flipped .clue-title');
  const idsD = await flipAll(d);
  const dTitle = await d.page.textContent('.clue-card.flipped .clue-title');
  assert(idsHost.length === 2 && idsB.length === 2 && idsD.length === 2, '3 人本第一轮每人应分到 2 条线索');
  const allIds = idsHost.concat(idsB, idsD).sort().join(',');
  assert(allIds === 'c1,c2,c3,c4,c5,c6', '第一轮线索分配应覆盖 c1~c6，实际 ' + allIds);
  await host.page.waitForTimeout(400);
  [host, b, d].forEach((c, i) => {
    assert(c.writes.length === beforeWrites[i], c.tag + ' 翻牌阶段不应产生网络写请求: ' + c.writes.slice(beforeWrites[i]).join(' | '));
  });
  for (const c of [host, b, d]) {
    assert((await c.page.$$('.clue-state.private')).length === 2, c.tag + ' 第一轮线索应默认暂不公开');
    assert((await c.page.$$('.search-card .public-clue-list .clue-row')).length === 0, c.tag + ' 默认不应出现公开线索列表');
  }
  const flipKey = await host.page.evaluate(() => {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf('mj:flip:') === 0) keys.push(k + '=' + localStorage.getItem(k));
    }
    return keys;
  });
  assert(flipKey.length === 2 && flipKey.every(k => k.endsWith('=1')), '本地翻牌记录异常: ' + flipKey.join(','));

  // 丙刷新恢复：仍在搜证阶段，翻牌记录保留
  await d.page.reload({ waitUntil: 'domcontentloaded' });
  await waitPhase(d, 'search', 30000);
  await d.page.waitForSelector('.clue-card.flipped[data-id="' + idsD[0] + '"]', { timeout: 10000 });
  const restoredText = await d.page.textContent('.game');
  assert(restoredText.indexOf('停摆的钟表店') >= 0, '刷新恢复后剧本标题丢失');

  // 房主公开自己的线索，乙丙立即可见；未公开的仍仅持有者可见
  await host.page.click('.search-card [data-act="toggle-clue"][data-id="' + idsHost[0] + '"]');
  await host.page.waitForSelector('.clue-card-wrap.is-public', { timeout: 10000 });
  await Promise.all([
    waitCount(b, '.search-card .public-clue-list .clue-row', 1),
    waitCount(d, '.search-card .public-clue-list .clue-row', 1)
  ]);
  const bSearchText = await b.page.textContent('.game');
  assert(bSearchText.indexOf(hostTitle) >= 0, '乙应看到房主公开的线索');
  assert(bSearchText.indexOf(dTitle) < 0, '乙不应看到丙未公开的线索');
  assert((await host.page.textContent('.game')).indexOf(bTitle) < 0, '房主不应看到乙未公开的线索');
  assert((await d.page.textContent('.game')).indexOf(bTitle) < 0, '丙不应看到乙未公开的线索');
  assert((await host.page.$$('.search-card .public-clue-list .clue-row')).length === 0, '房主自己的公开线索仍显示在卡片区');
  await shot(host.page, 'search-round1');

  // 全员 ready → 进入讨论
  await clickReady(d);
  await clickReady(b);
  await waitText(host, '.ready-count', '2 / 3');
  await clickReady(host);
  await waitText(host, '.ready-count', '3 / 3');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'discuss'), waitPhase(b, 'discuss'), waitPhase(d, 'discuss')]);
  for (const c of [host, b, d]) {
    assert((await c.page.$$('.discuss-card .public-clue-list .clue-row')).length === 1, c.tag + ' 讨论阶段应只公开已公开的 1 条线索');
    assert((await c.page.textContent('.discuss-card')).indexOf(hostTitle) >= 0, c.tag + ' 讨论阶段缺少已公开线索正文');
  }
  assert((await host.page.$$('.discuss-card .private-clue-list .clue-row')).length === 1, '房主未公开的另一条线索应留在私有列表');
  assert((await b.page.$$('.discuss-card .private-clue-list .clue-row')).length === 2, '乙讨论页应显示自己的 2 条暂不公开线索');
  assert((await d.page.$$('.discuss-card .private-clue-list .clue-row')).length === 2, '丙讨论页应显示自己的 2 条暂不公开线索');
  const hostDisc = await host.page.textContent('.discuss-card');
  assert(hostDisc.indexOf(bTitle) < 0 && hostDisc.indexOf(dTitle) < 0, '房主不应看到其他人未公开的线索');
  const bDisc = await b.page.textContent('.discuss-card');
  assert(bDisc.indexOf(bTitle) >= 0 && bDisc.indexOf(dTitle) < 0, '乙讨论页可见范围异常');
  const dDisc = await d.page.textContent('.discuss-card');
  assert(dDisc.indexOf(dTitle) >= 0 && dDisc.indexOf(bTitle) < 0, '丙讨论页可见范围异常');
  await shot(b.page, 'discuss-private');

  // 乙在讨论阶段公开自己的线索
  await b.page.click('.discuss-card .private-clue-list [data-act="toggle-clue"][data-id="' + idsB[0] + '"]');
  await Promise.all([
    waitCount(host, '.discuss-card .public-clue-list .clue-row', 2),
    waitCount(b, '.discuss-card .public-clue-list .clue-row', 2),
    waitCount(d, '.discuss-card .public-clue-list .clue-row', 2)
  ]);
  assert((await b.page.$$('.discuss-card .private-clue-list .clue-row')).length === 1, '乙公开一条后仍应保留 1 条私有线索');
  assert((await host.page.$$('.discuss-card .private-clue-list .clue-row')).length === 1, '乙公开不应改变房主私有线索数');
  assert((await d.page.$$('.discuss-card .private-clue-list .clue-row')).length === 2, '乙公开不应改变丙私有线索数');
  assert((await host.page.textContent('.discuss-card')).indexOf(bTitle) >= 0, '房主应看到乙新公开的线索');
  assert((await host.page.textContent('.discuss-card')).indexOf(dTitle) < 0, '房主仍不应看到丙未公开线索');

  // 房主在讨论阶段把线索收回为暂不公开
  await host.page.click('.discuss-card .public-clue-list [data-act="toggle-clue"][data-id="' + idsHost[0] + '"]');
  await Promise.all([
    waitCount(host, '.discuss-card .public-clue-list .clue-row', 1),
    waitCount(b, '.discuss-card .public-clue-list .clue-row', 1),
    waitCount(d, '.discuss-card .public-clue-list .clue-row', 1)
  ]);
  await host.page.waitForSelector('.discuss-card .private-clue-list .clue-row', { timeout: 10000 });
  assert((await host.page.$$('.discuss-card .private-clue-list .clue-row')).length === 2, '房主收回后两条线索都应在私有列表');
  assert((await host.page.textContent('.discuss-card')).indexOf(hostTitle) >= 0, '房主收回后应仍能看到自己的线索');
  assert((await b.page.textContent('.discuss-card')).indexOf(hostTitle) < 0, '收回后乙不应再看到房主线索');
  assert((await d.page.textContent('.discuss-card')).indexOf(hostTitle) < 0, '收回后丙不应再看到房主线索');
  assert((await host.page.textContent('.discuss-card')).indexOf(dTitle) < 0, '房主始终不应看到丙未公开线索');

  // 第二轮搜证
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'search'), waitPhase(b, 'search'), waitPhase(d, 'search')]);
  // 第二轮搜证可点击顶部【搜证 1】回看第一轮线索，再返回当前阶段
  await b.page.click('.steps-strip [data-act="review-step"][data-idx="1"]');
  await b.page.waitForSelector('.search-review', { timeout: 10000 });
  await waitText(b, '.search-review .card-head h2', '第一轮');
  await waitText(b, '.action-bar [data-act="resume-phase"]', '返回当前阶段 · 搜证 2');
  await b.page.click('.action-bar [data-act="resume-phase"]');
  await b.page.waitForSelector('.search-card:not(.search-review)', { timeout: 10000 });
  await waitText(b, '.search-card .card-head h2', '第二轮');
  const ids2Host = await flipAll(host);
  const h2Title = await host.page.textContent('.clue-card.flipped .clue-title');
  const ids2B = await flipAll(b);
  const b2Title = await b.page.textContent('.clue-card.flipped .clue-title');
  const ids2D = await flipAll(d);
  const d2Title = await d.page.textContent('.clue-card.flipped .clue-title');
  assert(ids2Host.length === 2 && ids2B.length === 2 && ids2D.length === 2, '第二轮每人应分到 2 条线索');
  const allIds2 = ids2Host.concat(ids2B, ids2D).sort().join(',');
  assert(allIds2 === 'c10,c11,c12,c7,c8,c9', '第二轮线索分配应覆盖 c7~c12，实际 ' + allIds2);
  for (const c of [host, b, d]) {
    assert((await c.page.$$('.clue-state.private')).length === 2, c.tag + ' 第二轮线索应默认暂不公开');
    assert((await c.page.$$('.search-card .public-clue-list .clue-row')).length === 0, c.tag + ' 第二轮默认不应公开线索');
  }
  assert((await b.page.textContent('.game')).indexOf(h2Title) < 0, '乙不应看到房主第二轮未公开线索');
  assert((await b.page.textContent('.game')).indexOf(d2Title) < 0, '乙不应看到丙第二轮未公开线索');

  await host.page.click('.search-card [data-act="toggle-clue"][data-id="' + ids2Host[0] + '"]');
  await host.page.waitForSelector('.clue-card-wrap.is-public', { timeout: 10000 });
  await Promise.all([
    waitCount(b, '.search-card .public-clue-list .clue-row', 1),
    waitCount(d, '.search-card .public-clue-list .clue-row', 1)
  ]);
  assert((await b.page.textContent('.game')).indexOf(h2Title) >= 0, '乙应看到房主第二轮公开线索');
  assert((await b.page.textContent('.game')).indexOf(b2Title) >= 0, '乙应始终看到自己的线索');

  await clickReady(b);
  await clickReady(d);
  await waitText(host, '.ready-count', '2 / 3');
  await clickReady(host);
  await waitText(host, '.ready-count', '3 / 3');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'discuss'), waitPhase(b, 'discuss'), waitPhase(d, 'discuss')]);
  for (const c of [host, b, d]) {
    assert((await c.page.$$('.discuss-card .public-clue-list .clue-row')).length === 1, c.tag + ' 第二轮讨论应只公开 1 条线索');
  }
  assert((await b.page.$$('.discuss-card .private-clue-list .clue-row')).length === 2, '乙第二轮自有线索仍为私有');
  assert((await d.page.$$('.discuss-card .private-clue-list .clue-row')).length === 2, '丙第二轮自有线索仍为私有');
  assert((await host.page.$$('.discuss-card .private-clue-list .clue-row')).length === 1, '房主第二轮公开一条后应保留 1 条私有线索');
  assert((await host.page.textContent('.discuss-card')).indexOf(d2Title) < 0, '第二轮房主不应看到丙未公开线索');

  // 进入投票，丙离席
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'vote'), waitPhase(b, 'vote'), waitPhase(d, 'vote')]);
  await leaveAndConfirm(d);
  await waitText(host, '.ready-count', '0 / 2', 20000);
  await waitText(b, '.ready-count', '0 / 2', 20000);
  await shot(host.page, 'vote');

  // 房主票本地暂存，乙票推送；揭晓
  await host.page.click('[data-act="vote-select"][data-id="shen"]');
  await host.page.click('[data-act="vote-confirm"]');
  await waitText(host, '[data-act="vote-confirm"]', '确认改票');
  await b.page.click('[data-act="vote-select"][data-id="shen"]');
  await b.page.click('[data-act="vote-confirm"]');
  await waitText(host, '.ready-count', '2 / 2', 20000);
  await waitText(host, '[data-act="advance"]', '揭晓真相');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'reveal'), waitPhase(b, 'reveal')]);
  const resText = await host.page.textContent('.result-card');
  assert(resText.indexOf('真凶：沈曼') >= 0, '复盘应显示真凶沈曼，实际: ' + resText.slice(0, 80));
  assert(resText.indexOf('投对真凶 2 / 2') >= 0, '复盘投票统计异常');
  assert((await host.page.$$('.result-card .voter-row')).length === 2, '离席玩家不应计入投票人');
  const truthText = await b.page.textContent('.truth-card');
  assert(truthText.indexOf('案件真相') >= 0 && truthText.indexOf('20:55') >= 0, '真相时间线缺失');
  assert((await host.page.$$('.role-secret')).length === 3, '复盘应露出 3 个角色秘密');
  await shot(host.page, 'reveal');

  // 线索簿 / 角色一览
  await host.page.click('.reveal-tools [data-act="open-clues"]');
  await host.page.waitForSelector('#sheetLayer:not([hidden])');
  assert((await host.page.$$('#sheetPanel .clue-row')).length === 12, '线索簿应列出全部 12 条线索');
  await host.page.click('#sheetPanel [data-act="sheet-close"]');
  await host.page.waitForSelector('#sheetLayer[hidden]', { state: 'hidden' });
  await host.page.click('[data-act="open-menu"]');
  await host.page.waitForSelector('#modalLayer:not([hidden])');
  await host.page.click('#modalPanel [data-act="open-roles"]');
  await host.page.waitForSelector('#sheetLayer:not([hidden])');
  assert((await host.page.$$('#sheetPanel .role-row')).length === 3, '角色一览应显示 3 个角色');
  await host.page.click('#sheetPanel [data-act="sheet-close"]');

  // 一局结束：房主回到房间，全员（含成员）回到等待室
  assert((await host.page.$$('[data-act="back-to-room"]')).length === 1, '房主复盘页应提供【回到房间】');
  assert((await host.page.textContent('[data-act="back-to-room"]')).indexOf('回到房间') >= 0, '回到房间按钮文案异常');
  assert((await host.page.$$('.action-bar [data-act="leave-room"]')).length === 1, '房主复盘页应提供【解散房间】');
  assert((await host.page.textContent('.action-bar [data-act="leave-room"]')).indexOf('解散房间') >= 0, '解散房间按钮文案异常');
  assert((await b.page.$$('[data-act="back-to-room"]')).length === 0, '成员复盘页不应出现回到房间按钮');
  await host.page.click('[data-act="back-to-room"]');
  await Promise.all([
    host.page.waitForSelector('.waiting', { timeout: 25000 }),
    b.page.waitForSelector('.waiting', { timeout: 25000 })
  ]);
  assert((await host.page.textContent('.code-big')).replace(/\s+/g, '') === code, '回到房间后房号应保持不变');
  assert((await b.page.textContent('.code-big')).replace(/\s+/g, '') === code, '成员回到房间后房号应与原房间一致');
  assert((await host.page.$$('.seat.filled')).length === 2, '回到房间后应保留当前 2 个在座玩家');
  assert((await b.page.$$('.seat.filled')).length === 2, '成员回到房间后应看到保留的座位');
  await shot(host.page, 'back-to-room');

  // 回到房间后房主可再次解散，全员回首页
  await leaveAndConfirm(host);
  await b.page.waitForSelector('.landing', { timeout: 25000 });
}

async function scenarioC(browser) {
  const host = await newClient(browser, '窄屏房主', NARROW);
  const m1 = await newClient(browser, '四甲');
  const m2 = await newClient(browser, '四乙');
  const m3 = await newClient(browser, '四丙');
  cleanup.push(host, m1, m2, m3);
  await Promise.all([boot(host), boot(m1), boot(m2), boot(m3)]);
  await assertNoOverflow(host.page, '首页 320px');
  const code = await createRoom(host, randName('主'));
  await assertNoOverflow(host.page, '等待室 320px');
  await host.page.evaluate(() => { window.__waitRoot = document.querySelector('.waiting'); });
  const m3Name = randName('三');
  await joinRoom(m1, code, randName('一'));
  await joinRoom(m2, code, randName('二'));
  await joinRoom(m3, code, m3Name);
  await host.page.waitForFunction(() => document.querySelectorAll('.seat.filled').length === 4, null, { timeout: 25000 });
  assert(await host.page.evaluate(() => document.querySelector('.waiting') === window.__waitRoot), '有人进入等待室时不应整页重绘');

  await leaveAndConfirm(m3);
  await host.page.waitForFunction(() => document.querySelectorAll('.seat.filled').length === 3, null, { timeout: 25000 });
  assert(await host.page.evaluate(() => document.querySelector('.waiting') === window.__waitRoot), '有人退出等待室时不应整页重绘');
  await joinRoom(m3, code, m3Name);
  await host.page.waitForFunction(() => document.querySelectorAll('.seat.filled').length === 4, null, { timeout: 25000 });
  await Promise.all([host, m1, m2, m3].map(c =>
    c.page.waitForSelector('.pick-card.active[data-id="audit-midnight"]', { timeout: 25000 })));

  await host.page.waitForSelector('.pick-card[data-id="audit-midnight"]', { timeout: 25000 });
  assert((await host.page.$$('.pick-card')).length === 9, '4 人等待室应列出 9 个 4 人本');
  await host.page.waitForSelector('.pick-card[data-id="dsh-photo-studio"]', { timeout: 25000 });
  const hostScrollBefore = await host.page.evaluate(() => {
    window.scrollTo(0, 60);
    document.querySelector('.pick-card[data-id="ash-locked-room"]').click();
    return window.scrollY;
  });
  await host.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 15000 });
  const hostSwitchState = await host.page.evaluate(() => ({
    sameRoot: document.querySelector('.waiting') === window.__waitRoot,
    y: window.scrollY
  }));
  assert(hostSwitchState.sameRoot, '房主切换剧本时不应整页重绘');
  assert(Math.abs(hostSwitchState.y - hostScrollBefore) <= 2, '房主切换剧本时不应跳回顶部: ' + hostScrollBefore + ' -> ' + hostSwitchState.y);
  await host.page.waitForFunction(() => window.MMN.getRoomView().pending.scriptId === 'ash-locked-room', null, { timeout: 15000 });
  await m1.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 25000 });
  await m2.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 25000 });
  await m3.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 25000 });
  await host.page.waitForFunction(() => {
    const btn = document.querySelector('[data-act="start-game"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'claiming'), waitPhase(m1, 'claiming'), waitPhase(m2, 'claiming'), waitPhase(m3, 'claiming')]);
  await claimAllRoles([host, m1, m2, m3]);
  await hostStartReading(host, [host, m1, m2, m3]);
  const title = await host.page.textContent('.g-title strong');
  assert(title.indexOf('灰烬密室') >= 0, '4 人本标题异常: ' + title);
  await assertNoOverflow(host.page, '读本页 320px');
  await shot(host.page, 'reading-4p-320');

  // 房主解散，成员收到关闭并回首页
  await leaveAndConfirm(host);
  await Promise.all([
    m1.page.waitForSelector('.landing', { timeout: 20000 }),
    m2.page.waitForSelector('.landing', { timeout: 20000 }),
    m3.page.waitForSelector('.landing', { timeout: 20000 })
  ]);
}

async function scenarioD(browser) {
  const host = await newClient(browser, '情感房主');
  const m1 = await newClient(browser, '情感甲');
  const m2 = await newClient(browser, '情感乙');
  const m3 = await newClient(browser, '情感丙');
  cleanup.push(host, m1, m2, m3);
  await Promise.all([boot(host), boot(m1), boot(m2), boot(m3)]);
  await host.page.evaluate(function () {
    window.__trackCalls = [];
    const origStart = window.BG && window.BG.onlineStart;
    const origEnd = window.BG && window.BG.onlineEnd;
    if (origStart) window.BG.onlineStart = function (n) { window.__trackCalls.push(['start', n]); return origStart.apply(this, arguments); };
    if (origEnd) window.BG.onlineEnd = function (r) { window.__trackCalls.push(['end', r]); return origEnd.apply(this, arguments); };
  });
  const code = await createRoom(host, randName('故'));
  await joinRoom(m1, code, randName('一'));
  await joinRoom(m2, code, randName('二'));
  await joinRoom(m3, code, randName('三'));

  const pick = '.pick-card[data-id="dsh-unopened-letter"]';
  await Promise.all([host, m1, m2, m3].map(c =>
    c.page.waitForSelector('.pick-card.active[data-id="audit-midnight"]', { timeout: 25000 })));
  await host.page.waitForSelector(pick, { timeout: 25000 });
  await host.page.click(pick);
  await host.page.waitForSelector(pick + '.active', { timeout: 15000 });
  await host.page.waitForFunction(() => window.MMN.getRoomView().pending.scriptId === 'dsh-unopened-letter', null, { timeout: 15000 });
  await Promise.all([
    m1.page.waitForSelector(pick + '.active', { timeout: 25000 }),
    m2.page.waitForSelector(pick + '.active', { timeout: 25000 }),
    m3.page.waitForSelector(pick + '.active', { timeout: 25000 })
  ]);
  await host.page.waitForFunction(() => {
    const btn = document.querySelector('[data-act="start-game"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'claiming'), waitPhase(m1, 'claiming'), waitPhase(m2, 'claiming'), waitPhase(m3, 'claiming')]);
  await claimAllRoles([host, m1, m2, m3]);
  await hostStartReading(host, [host, m1, m2, m3]);
  const readText = await host.page.textContent('.game');
  assert(readText.indexOf('没拆的那封信') >= 0 && readText.indexOf('你的角色本') >= 0, '情感本读本页异常');
  await waitText(host, '[data-act="advance"]', '进入分享');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'discuss'), waitPhase(m1, 'discuss'), waitPhase(m2, 'discuss'), waitPhase(m3, 'discuss')]);
  const discussText = await host.page.textContent('.discuss-card');
  assert(discussText.indexOf('分享与还原') >= 0, '情感本分享页异常');
  assert((await host.page.$$('.clue-row')).length === 0, '情感本不应出现搜证线索');
  await waitText(host, '[data-act="advance"]', '进入复盘');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'reveal'), waitPhase(m1, 'reveal'), waitPhase(m2, 'reveal'), waitPhase(m3, 'reveal')]);
  const resText = await host.page.textContent('.result-card');
  assert(resText.indexOf('情感还原') >= 0 && resText.indexOf('没拆的那封信') >= 0, '情感本复盘头图异常');
  const truthText = await host.page.textContent('.truth-card');
  assert(truthText.indexOf('故事真相') >= 0 && truthText.indexOf('那封没拆的信') >= 0, '情感本复盘缺少信件');
  assert(truthText.indexOf('这边的教室在三楼') >= 0, '情感本复盘缺少信件原文');
  assert((await host.page.$$('.role-secret')).length === 4, '情感本复盘应露出 4 个角色秘密');
  assert((await host.page.$$('.reveal-tools [data-act="open-clues"]')).length === 0, '情感本复盘不应出现线索簿按钮');
  await shot(host.page, 'story-reveal');

  const track1 = await host.page.evaluate(function () {
    return {
      calls: window.__trackCalls.slice(),
      rec: JSON.parse(localStorage.getItem('mini-jubensha-track') || 'null')
    };
  });
  assert(track1.calls.length === 2 && track1.calls[0][0] === 'start' && track1.calls[0][1] === 4, '联机开局应上报 1 次且玩家数为 4: ' + JSON.stringify(track1.calls));
  assert(track1.calls[1][0] === 'end' && track1.calls[1][1] === 'done', '情感本结算应上报 done: ' + JSON.stringify(track1.calls));
  assert(track1.rec && track1.rec.ended === true, '本局结算记录未落盘');

  // 情感本复盘同样支持房主回到房间，保留原剧本与 4 个座位
  assert((await host.page.$$('[data-act="back-to-room"]')).length === 1, '情感本复盘页应提供【回到房间】');
  await host.page.click('[data-act="back-to-room"]');
  await Promise.all([
    host.page.waitForSelector('.waiting', { timeout: 25000 }),
    m1.page.waitForSelector('.waiting', { timeout: 25000 }),
    m2.page.waitForSelector('.waiting', { timeout: 25000 }),
    m3.page.waitForSelector('.waiting', { timeout: 25000 })
  ]);
  await Promise.all([
    host.page.waitForSelector(pick + '.active', { timeout: 25000 }),
    m1.page.waitForSelector(pick + '.active', { timeout: 25000 }),
    m2.page.waitForSelector(pick + '.active', { timeout: 25000 }),
    m3.page.waitForSelector(pick + '.active', { timeout: 25000 })
  ]);
  assert((await host.page.$$('.seat.filled')).length === 4, '情感本回到房间后应保留 4 个座位');

  // 回到房间后重开第二局：应再次上报开局；中途解散房主端补报 left
  await host.page.waitForFunction(() => {
    const btn = document.querySelector('[data-act="start-game"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'claiming'), waitPhase(m1, 'claiming'), waitPhase(m2, 'claiming'), waitPhase(m3, 'claiming')]);
  const track2 = await host.page.evaluate(function () {
    return {
      calls: window.__trackCalls.slice(),
      rec: JSON.parse(localStorage.getItem('mini-jubensha-track') || 'null')
    };
  });
  assert(track2.calls.length === 3 && track2.calls[2][0] === 'start' && track2.calls[2][1] === 4, '回到房间再开一局应再次上报开局: ' + JSON.stringify(track2.calls));
  assert(track2.rec && track2.rec.ended === false && track2.rec.startedAt !== track1.rec.startedAt, '第二局开局记录未更新');

  await leaveAndConfirm(host);
  const track3 = await host.page.evaluate(function () {
    return {
      calls: window.__trackCalls.slice(),
      rec: JSON.parse(localStorage.getItem('mini-jubensha-track') || 'null')
    };
  });
  assert(track3.calls.length === 4 && track3.calls[3][0] === 'end' && track3.calls[3][1] === 'left', '局中解散应补报 left: ' + JSON.stringify(track3.calls));
  await Promise.all([
    m1.page.waitForSelector('.landing', { timeout: 20000 }),
    m2.page.waitForSelector('.landing', { timeout: 20000 }),
    m3.page.waitForSelector('.landing', { timeout: 20000 })
  ]);
}

async function scenarioE(browser) {
  const host = await newClient(browser, '复盘房主');
  const m1 = await newClient(browser, '复盘甲');
  const m2 = await newClient(browser, '复盘乙');
  cleanup.push(host, m1, m2);
  await Promise.all([boot(host), boot(m1), boot(m2)]);
  const code = await createRoom(host, randName('复主'));
  await joinRoom(m1, code, randName('复甲'));
  await joinRoom(m2, code, randName('复乙'));
  await host.page.waitForFunction(function () {
    const btn = document.querySelector('[data-act="start-game"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'claiming'), waitPhase(m1, 'claiming'), waitPhase(m2, 'claiming')]);
  await claimAllRoles([host, m1, m2]);
  await hostStartReading(host, [host, m1, m2]);
  const phases = ['search', 'discuss', 'search', 'discuss', 'vote'];
  for (const phase of phases) {
    await waitText(host, '[data-act="advance"]', '');
    await host.page.click('[data-act="advance"]');
    await waitPhase(host, phase);
  }
  await Promise.all([waitPhase(host, 'vote'), waitPhase(m1, 'vote'), waitPhase(m2, 'vote')]);
  for (const c of [host, m1, m2]) {
    await c.page.click('.vote-role');
    await c.page.waitForSelector('[data-act="vote-confirm"]:not([disabled])', { timeout: 10000 });
    await c.page.click('[data-act="vote-confirm"]');
    await c.page.waitForSelector('.vote-role.selected', { timeout: 10000 });
  }
  await waitText(host, '[data-act="advance"]', '揭晓真相', 20000);
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'reveal'), waitPhase(m1, 'reveal'), waitPhase(m2, 'reveal')]);

  const beforeCard = await host.page.textContent('.result-card');
  const beforeRows = (await host.page.$$('.result-card .voter-row')).length;
  const beforeDeparted = await host.page.evaluate(() => JSON.stringify((window.MMR.getState() || {}).departed || {}));
  assert(beforeRows === 3, '复盘页应包含全部 3 位玩家投票记录');
  assert(beforeDeparted === '{}', '复盘前不应有离席标记');

  // 结算后成员退出房间，不应改动复盘页面的投票记录
  await leaveAndConfirm(m1);
  await host.page.waitForTimeout(3200);
  assert((await host.page.$$('.game.phase-reveal')).length === 1, '成员复盘期退出后房主应仍在复盘页');
  assert((await host.page.textContent('.result-card')) === beforeCard, '成员复盘期退出后投票统计不应变化');
  assert((await host.page.$$('.result-card .voter-row')).length === beforeRows, '成员复盘期退出后投票人记录不应减少');
  const afterDeparted = await host.page.evaluate(() => JSON.stringify((window.MMR.getState() || {}).departed || {}));
  assert(afterDeparted === '{}', '复盘阶段不应写入离席标记: ' + afterDeparted);

  await leaveAndConfirm(host);
  await m2.page.waitForSelector('.landing', { timeout: 25000 });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    await scenarioA(browser);
    console.log('scenario A ok');
    await scenarioB(browser);
    console.log('scenario B ok');
    await scenarioC(browser);
    console.log('scenario C ok');
    await scenarioD(browser);
    console.log('scenario D ok');
    await scenarioE(browser);
    console.log('scenario E ok');
  } catch (e) {
    failures.push(e && e.stack ? e.stack : String(e));
  } finally {
    for (const c of cleanup) {
      try { await c.ctx.close(); } catch (e) {}
    }
    await browser.close();
  }

  const badProblems = problems.filter(p => p.kind === 'pageerror' || p.kind === 'console' || p.kind === 'http');
  if (failures.length || badProblems.length) {
    if (failures.length) console.error('FAILURES:\n' + failures.join('\n'));
    if (badProblems.length) console.error('PROBLEMS:\n' + badProblems.map(p => p.tag + ' [' + p.kind + '] ' + p.text).join('\n'));
    if (appLog.length) console.error('APP LOG (tail):\n' + appLog.slice(-20).join('\n'));
    process.exit(1);
  }
  console.log('test-e2e: all scenarios passed, problems=0');
}

main();
