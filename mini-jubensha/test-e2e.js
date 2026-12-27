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

async function createRoom(c, name, waitReady) {
  const p = c.page;
  await p.fill('#mmName', name);
  await p.click('[data-act="create-room"]');
  await p.waitForSelector('.waiting', { timeout: 25000 });
  const code = (await p.textContent('.code-big')).replace(/\s+/g, '');
  if (!/^\d{4}$/.test(code)) throw new Error('房间号异常: ' + code);
  return code;
}

async function joinRoom(c, code, name) {
  const p = c.page;
  await p.fill('#mmName', name);
  await p.fill('#mmCode', code);
  await p.click('[data-act="join-room"]');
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
  const btn = await p.$('[data-act="ready"]:not([disabled])');
  if (!btn) return;
  await btn.click();
  await p.waitForSelector('.btn.done', { timeout: 10000 });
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

const cleanup = [];
let failures = [];

async function scenarioA(browser) {
  const c = await newClient(browser, '窄屏首页', NARROW);
  cleanup.push(c);
  await boot(c);
  await assertNoOverflow(c.page, '首页 320px');
  const landingText = await c.page.textContent('.landing');
  assert(landingText.indexOf('迷你剧本杀') >= 0, '首页缺少标题');
  assert(landingText.indexOf('停摆的钟表店') >= 0, '剧本架缺少 3 人本');
  assert(landingText.indexOf('夜场') >= 0, '剧本架缺少 6 人本');
  assert(landingText.indexOf('没拆的那封信') >= 0, '剧本架缺少情感还原本');
  await c.page.click('[data-act="show-rules"]');
  await c.page.waitForSelector('#modalLayer:not([hidden]) .modal-card');
  const modalText = await c.page.textContent('#modalPanel');
  assert(modalText.indexOf('搜证') >= 0 && modalText.indexOf('投票') >= 0, '规则弹层内容异常');
  await c.page.click('#modalPanel [data-act="modal-close"]');
  await c.page.waitForSelector('#modalLayer[hidden]', { state: 'hidden' });
  await shot(c.page, 'landing-320');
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
  await shot(host.page, 'waiting-3p');

  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'reading'), waitPhase(b, 'reading'), waitPhase(d, 'reading')]);
  const hostRole = await host.page.textContent('.role-card.mine');
  assert(hostRole.indexOf('你的角色本') >= 0 && hostRole.indexOf('当晚经历') >= 0, '房主角色本渲染异常');
  const readText = await b.page.textContent('.game');
  assert(readText.indexOf('同场角色') >= 0, '读本页缺少同场角色');
  await shot(host.page, 'reading');

  // 乙、丙先 ready
  await clickReady(b);
  await clickReady(d);
  await waitText(host, '.ready-count', '2 / 3');
  await clickReady(host);
  await waitText(host, '.ready-count', '3 / 3');
  await waitText(host, '[data-act="advance"]', '进入搜证');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'search'), waitPhase(b, 'search'), waitPhase(d, 'search')]);

  // 第一轮搜证：每人 1 张卡，本地翻牌，不产生写请求
  const beforeWrites = [host, b, d].map(c => c.writes.length);
  const idsHost = await flipAll(host);
  const idsB = await flipAll(b);
  const idsD = await flipAll(d);
  assert(idsHost.length === 1 && idsB.length === 1 && idsD.length === 1, '3 人本第一轮每人应分到 1 条线索');
  const allIds = [idsHost[0], idsB[0], idsD[0]].sort().join(',');
  assert(allIds === 'c1,c2,c3', '第一轮线索分配应覆盖 c1,c2,c3，实际 ' + allIds);
  await host.page.waitForTimeout(400);
  [host, b, d].forEach((c, i) => {
    assert(c.writes.length === beforeWrites[i], c.tag + ' 翻牌阶段不应产生网络写请求: ' + c.writes.slice(beforeWrites[i]).join(' | '));
  });
  const flipKey = await host.page.evaluate(() => {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf('mj:flip:') === 0) keys.push(k + '=' + localStorage.getItem(k));
    }
    return keys;
  });
  assert(flipKey.length === 1 && flipKey[0].endsWith('=1'), '本地翻牌记录异常: ' + flipKey.join(','));
  await shot(host.page, 'search-round1');

  // 丙刷新恢复：仍在搜证阶段，翻牌记录保留
  await d.page.reload({ waitUntil: 'domcontentloaded' });
  await waitPhase(d, 'search', 30000);
  await d.page.waitForSelector('.clue-card.flipped[data-id="' + idsD[0] + '"]', { timeout: 10000 });
  const restoredText = await d.page.textContent('.game');
  assert(restoredText.indexOf('停摆的钟表店') >= 0, '刷新恢复后剧本标题丢失');

  // 全员 ready → 进入讨论
  await clickReady(d);
  await clickReady(b);
  await waitText(host, '.ready-count', '2 / 3');
  await clickReady(host);
  await waitText(host, '.ready-count', '3 / 3');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'discuss'), waitPhase(b, 'discuss'), waitPhase(d, 'discuss')]);
  for (const c of [host, b, d]) {
    assert((await c.page.$$('.clue-row')).length === 3, c.tag + ' 讨论阶段应公开第一轮 3 条线索');
  }
  const discussText = await b.page.textContent('.discuss-card');
  assert(discussText.indexOf('慢了 25 分钟的座钟') >= 0, '讨论阶段缺少线索正文');

  // 第二轮搜证
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'search'), waitPhase(b, 'search'), waitPhase(d, 'search')]);
  for (const c of [host, b, d]) {
    const ids = await flipAll(c);
    assert(ids.length === 1, c.tag + ' 第二轮应分到 1 条线索');
    await clickReady(c);
  }
  await waitText(host, '.ready-count', '3 / 3');
  await host.page.click('[data-act="advance"]');
  await Promise.all([waitPhase(host, 'discuss'), waitPhase(b, 'discuss'), waitPhase(d, 'discuss')]);
  assert((await host.page.$$('.clue-row')).length === 3, '第二轮讨论应公开 3 条线索');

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
  assert((await host.page.$$('#sheetPanel .clue-row')).length === 6, '线索簿应列出全部 6 条线索');
  await host.page.click('#sheetPanel [data-act="sheet-close"]');
  await host.page.waitForSelector('#sheetLayer[hidden]', { state: 'hidden' });
  await host.page.click('[data-act="open-menu"]');
  await host.page.waitForSelector('#modalLayer:not([hidden])');
  await host.page.click('#modalPanel [data-act="open-roles"]');
  await host.page.waitForSelector('#sheetLayer:not([hidden])');
  assert((await host.page.$$('#sheetPanel .role-row')).length === 3, '角色一览应显示 3 个角色');
  await host.page.click('#sheetPanel [data-act="sheet-close"]');

  // 乙离开，房主解散
  await b.page.click('[data-act="leave-room"]');
  await b.page.waitForSelector('[data-act="confirm-leave"]');
  await b.page.click('[data-act="confirm-leave"]');
  await b.page.waitForSelector('.landing', { timeout: 25000 });
  await leaveAndConfirm(host);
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
  await joinRoom(m1, code, randName('一'));
  await joinRoom(m2, code, randName('二'));
  await joinRoom(m3, code, randName('三'));

  await host.page.waitForSelector('.pick-card[data-id="audit-midnight"]', { timeout: 25000 });
  assert((await host.page.$$('.pick-card')).length === 9, '4 人等待室应列出 9 个 4 人本');
  await host.page.waitForSelector('.pick-card[data-id="dsh-photo-studio"]', { timeout: 25000 });
  await host.page.click('.pick-card[data-id="ash-locked-room"]');
  await host.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 15000 });
  await m1.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 25000 });
  await m2.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 25000 });
  await m3.page.waitForSelector('.pick-card.active[data-id="ash-locked-room"]', { timeout: 25000 });
  await host.page.waitForFunction(() => {
    const btn = document.querySelector('[data-act="start-game"]');
    return btn && !btn.disabled;
  }, null, { timeout: 25000 });
  await host.page.click('[data-act="start-game"]');
  await Promise.all([waitPhase(host, 'reading'), waitPhase(m1, 'reading'), waitPhase(m2, 'reading'), waitPhase(m3, 'reading')]);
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
  const code = await createRoom(host, randName('故'));
  await joinRoom(m1, code, randName('一'));
  await joinRoom(m2, code, randName('二'));
  await joinRoom(m3, code, randName('三'));

  const pick = '.pick-card[data-id="dsh-unopened-letter"]';
  await host.page.waitForSelector(pick, { timeout: 25000 });
  await host.page.click(pick);
  await host.page.waitForSelector(pick + '.active', { timeout: 15000 });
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
  await Promise.all([waitPhase(host, 'reading'), waitPhase(m1, 'reading'), waitPhase(m2, 'reading'), waitPhase(m3, 'reading')]);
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

  await leaveAndConfirm(host);
  await Promise.all([
    m1.page.waitForSelector('.landing', { timeout: 20000 }),
    m2.page.waitForSelector('.landing', { timeout: 20000 }),
    m3.page.waitForSelector('.landing', { timeout: 20000 })
  ]);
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
