/**
 * 传情画意OL · 端到端联机测试（Playwright / Chromium / 390x844 移动视口）
 *
 * 运行：node telestrations/test-e2e.js
 * 前置：node take-time/serve.js 在 8123 端口服务项目根
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:8123/telestrations/index.html';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEW = { width: 390, height: 844 };
const problems = [];
const ALL_CLIENTS = [];
let shotSeq = 0;
let currentStep = 'init';
let activeBrowser = null;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function log(msg) { console.log('[' + new Date().toISOString().slice(11, 19) + '] ' + msg); }

async function waitFor(fn, pred, label, timeout) {
  const t0 = Date.now();
  const limit = timeout || 45000;
  let last;
  while (Date.now() - t0 < limit) {
    try {
      last = await fn();
      if (pred(last)) return last;
    } catch (e) { last = e.message; }
    await sleep(120);
  }
  throw new Error('waitFor timeout: ' + label + ' (last=' + JSON.stringify(last).slice(0, 2000) + ')');
}

async function newClient(browser, tag, opts) {
  const o = opts || {};
  const ctx = await browser.newContext({
    viewport: o.viewport || VIEW,
    isMobile: true,
    hasTouch: true,
    reducedMotion: o.reducedMotion,
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const c = { ctx, page, tag, seat: null, expectedOffline: false };
  page.on('pageerror', e => {
    if (c.expectedOffline) return;
    problems.push({ tag, kind: 'pageerror', step: currentStep, text: e.message });
  });
  page.on('console', m => {
    const txt = m.text();
    if (m.type() === 'error' && !c.expectedOffline) {
      problems.push({ tag, kind: 'console', step: currentStep, text: txt.slice(0, 300) });
    }
  });
  page.on('response', res => {
    if (res.status() >= 400 && !c.expectedOffline) {
      problems.push({ tag, kind: 'http', step: currentStep, text: res.status() + ' ' + res.url().slice(0, 200) });
    }
  });
  page.on('dialog', d => d.accept());
  ALL_CLIENTS.push(c);
  return c;
}

async function shot(c, name) {
  shotSeq += 1;
  const page = c.page || c;
  const file = path.join(SHOTS, 'e2e-' + String(shotSeq).padStart(2, '0') + '-' + name + '.png');
  await sleep(280);
  await page.screenshot({ path: file });
  return file;
}

async function assertNoOverflow(c, label) {
  const m = await c.page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    win: window.innerWidth,
  }));
  assert(m.doc <= m.win + 1 && m.body <= m.win + 1, label + ' 出现横向溢出: ' + JSON.stringify(m));
}

async function boot(browser, tag, opts) {
  const c = await newClient(browser, tag, opts);
  await c.page.goto(opts && opts.url ? opts.url : BASE, { waitUntil: 'domcontentloaded' });
  await c.page.waitForSelector('.screen.landing', { timeout: 30000 });
  await c.page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 15000 });
  return c;
}

async function stateOf(c) {
  return c.page.evaluate(() => (window.CQR && CQR.getState && CQR.getState()) || null);
}
function waitS(c, pred, label, timeout) {
  return waitFor(() => stateOf(c), s => !!s && pred(s), (c.tag || '') + ' ' + label, timeout);
}
async function waitText(page, sel, re, label, timeout) {
  const t = await waitFor(() => page.textContent(sel), v => re.test(String(v || '')), label, timeout);
  return String(t || '');
}
async function seatOf(c) {
  return c.page.evaluate(() => window.CQN && CQN.getSeat());
}

async function createRoom(c, name) {
  const p = c.page;
  await p.click('[data-act="open-create"]');
  await p.waitForSelector('#createName');
  await p.fill('#createName', name);
  await p.click('#sheetPanel [data-act="submit-create"]');
  await p.waitForSelector('.screen.waiting .room-code', { timeout: 30000 });
  const code = (await p.textContent('.screen.waiting .room-code')).trim();
  assert(/^\d{4}$/.test(code), '房间号异常: ' + code);
  c.seat = await seatOf(c);
  assert(c.seat === 0, '房主座位应为 0，实际 ' + c.seat);
  return code;
}

async function joinViaInvite(browser, tag, url, code, name) {
  const c = await boot(browser, tag, { url });
  const p = c.page;
  await p.waitForSelector('#joinCode', { state: 'visible', timeout: 15000 });
  const pre = await p.inputValue('#joinCode');
  assert(pre === code, '邀请链接未预填房间号: ' + pre + ' vs ' + code);
  await p.fill('#joinName', name);
  await p.click('#sheetPanel [data-act="submit-join"]');
  await p.waitForSelector('.screen.waiting', { timeout: 30000 });
  c.seat = await seatOf(c);
  assert(typeof c.seat === 'number', '邀请加入后未拿到座位');
  return c;
}

async function joinManual(c, code, name) {
  const p = c.page;
  await p.click('[data-act="open-join"]');
  await p.waitForSelector('#joinCode');
  await p.fill('#joinCode', code);
  await p.fill('#joinName', name);
  await p.click('#sheetPanel [data-act="submit-join"]');
  await p.waitForSelector('.screen.waiting', { timeout: 30000 });
  c.seat = await seatOf(c);
  assert(typeof c.seat === 'number', '加入后未拿到座位');
}

async function drawStroke(page, seed) {
  const s = Number(seed) || 0;
  await page.waitForSelector('#draftCanvas', { state: 'visible' });
  const box = await page.locator('#draftCanvas').boundingBox();
  assert(box && box.width > 20 && box.height > 20, '画布尺寸异常: ' + JSON.stringify(box));
  const x0 = box.x + box.width * (0.18 + (s % 3) * 0.06);
  const y0 = box.y + box.height * (0.24 + (s % 2) * 0.08);
  const x1 = box.x + box.width * 0.78;
  const y1 = box.y + box.height * 0.72;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12);
  }
  await page.mouse.up();
  await sleep(100);
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.65);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(box.x + box.width * (0.3 + 0.3 * i / 8), box.y + box.height * (0.65 - 0.25 * i / 8));
  }
  await page.mouse.up();
  await sleep(120);
}

async function assertCanvasPainted(page, selector, label) {
  const info = await page.evaluate((sel) => {
    const c = document.querySelector(sel);
    if (!c) return { ok: false, error: 'missing' };
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d');
    if (!ctx) return { ok: false, error: 'no ctx' };
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 120 && data[i + 1] < 120 && data[i + 2] < 120) dark++;
    }
    return { ok: true, w: c.width, h: c.height, cw: rect.width, ch: rect.height, dark };
  }, selector);
  assert(info.ok, label + ' canvas 检查失败: ' + JSON.stringify(info));
  assert(info.w > 20 && info.h > 20, label + ' canvas 尺寸异常: ' + JSON.stringify(info));
  assert(info.dark > 30, label + ' canvas 未绘制出内容: ' + JSON.stringify(info));
}

async function submitPromptCards(c, value, opts) {
  const o = opts || {};
  const p = c.page;
  await p.waitForSelector('#answerInput', { state: 'visible' });
  if (o.pickCard) {
    const card = p.locator('#wordCards .word-card').first();
    await card.waitFor({ state: 'visible' });
    const word = await card.getAttribute('data-word');
    assert(word && word.length >= 2, '词卡内容异常: ' + word);
    await card.click();
    const picked = await p.inputValue('#answerInput');
    assert(picked === word, '点词卡未回填输入框: ' + picked + ' vs ' + word);
  }
  if (o.reroll) {
    const cardTexts = () => p.evaluate(() => Array.from(document.querySelectorAll('#wordCards .word-card')).map(b => (b.textContent || '').trim()));
    const before = await p.locator('#rerollBtn').textContent();
    assert(/剩\s*2\s*次/.test(before), '换词按钮文案异常: ' + before);
    const beforeCards = await cardTexts();
    const stateBefore = await stateOf(c);
    await p.click('#rerollBtn');
    await waitFor(() => p.locator('#rerollBtn').textContent(), t => /剩\s*1\s*次/.test(String(t || '')), c.tag + ' local reroll count 1');
    await waitFor(() => p.locator('#wordCards .word-card').count(), n => n === 3, c.tag + ' offers after reroll 1');
    const afterCards1 = await cardTexts();
    assert(afterCards1.length === 3 && afterCards1.join('|') !== beforeCards.join('|'), '换一组后词卡未变化: ' + beforeCards.join('|'));
    if (o.pickCard) {
      const pickedAfter = await p.inputValue('#answerInput');
      assert(pickedAfter === '', '换一组后应清空已选的旧词: ' + pickedAfter);
    }
    const stateAfter1 = await stateOf(c);
    assert(JSON.stringify(stateAfter1.acts || {}) === JSON.stringify(stateBefore.acts || {}), '换一组不应产生联网 act');
    assert(JSON.stringify(stateAfter1.wordOffers || {}) === JSON.stringify(stateBefore.wordOffers || {}), '换一组不应改动共享词卡');
    await p.click('#rerollBtn');
    await waitFor(() => p.evaluate(() => {
      const b = document.getElementById('rerollBtn');
      return !!(b && b.disabled && /换完了/.test(b.textContent || ''));
    }), v => v === true, c.tag + ' local reroll exhausted');
    await waitFor(() => p.locator('#wordCards .word-card').count(), n => n === 3, c.tag + ' offers after reroll 2');
    const afterCards2 = await cardTexts();
    assert(afterCards2.length === 3 && afterCards2.join('|') !== afterCards1.join('|'), '第二次换一组后词卡未变化: ' + afterCards1.join('|'));
    const stateAfter2 = await stateOf(c);
    assert(JSON.stringify(stateAfter2.acts || {}) === JSON.stringify(stateBefore.acts || {}), '第二次换一组不应产生联网 act');
    assert(JSON.stringify(stateAfter2.wordOffers || {}) === JSON.stringify(stateBefore.wordOffers || {}), '第二次换一组不应改动共享词卡');
  }
  await p.fill('#answerInput', value);
  await waitFor(() => p.evaluate(() => {
    const b = document.getElementById('submitWordBtn');
    return b && !b.disabled && b.textContent;
  }), v => !!v, c.tag + ' submit-word enabled');
  await p.click('#submitWordBtn');
  await p.waitForSelector('.submitted-note', { timeout: 15000 });
}

async function submitGuess(c, value) {
  const p = c.page;
  await p.waitForSelector('#answerInput', { state: 'visible' });
  await p.fill('#answerInput', value);
  await waitFor(() => p.evaluate(() => {
    const b = document.getElementById('submitWordBtn');
    return b && !b.disabled;
  }), v => v === true, c.tag + ' submit-guess enabled');
  await p.click('#submitWordBtn');
  await p.waitForSelector('.submitted-note', { timeout: 15000 });
}

async function waitAllState(clients, pred, label, timeout) {
  for (const c of clients) {
    await waitS(c, pred, label, timeout);
  }
}

async function waitSeenReady(c) {
  await c.page.waitForSelector('#revealPanel', { timeout: 30000 });
  await waitFor(() => c.page.evaluate(() => {
    const b = document.getElementById('seenBtn');
    return !!(b && !b.disabled && /看\s.+?\s的作品|查看全场结算/.test(b.textContent || ''));
  }), v => v === true, c.tag + ' reveal ready');
}

async function revealTitleIs(c, title, label) {
  await waitFor(() => c.page.textContent('.reveal-title').catch(() => ''), t => String(t || '').trim() === title, (label || c.tag) + ' title=' + title);
}

function expectedSeenLabel(nextTitle) {
  if (!nextTitle) return '查看全场结算';
  const owner = String(nextTitle).replace(/\s*的传话本$/, '');
  return '看 ' + owner + ' 的作品';
}

async function clickSeenNext(c, nextTitle) {
  await waitSeenReady(c);
  const label = expectedSeenLabel(nextTitle);
  const actual = await c.page.textContent('#seenBtn');
  assert(String(actual || '').includes(label), c.tag + ' 主按钮文案异常: ' + actual + ' 期望包含 ' + label);
  const before = await stateOf(c);
  await c.page.click('#seenBtn');
  if (nextTitle) {
    await revealTitleIs(c, nextTitle, c.tag + ' after local seen');
  } else {
    await c.page.waitForSelector('.result-panel', { timeout: 30000 });
  }
  const after = await stateOf(c);
  assert(after.phase === 'REVEAL', c.tag + ' 本地翻看不应改变共享 phase: ' + after.phase);
  assert(after.stageSeq === before.stageSeq, c.tag + ' 本地翻看不应改变 stageSeq');
  assert(JSON.stringify(after.acts || {}) === JSON.stringify(before.acts || {}), c.tag + ' 本地翻看不应产生联网 act');
  assert(!('revealSeen' in after), c.tag + ' 不应再下发 revealSeen');
}

async function clickDirectResult(c) {
  await waitFor(() => c.page.evaluate(() => {
    const b = document.getElementById('directResultBtn');
    return !!(b && !b.disabled);
  }), v => v === true, c.tag + ' direct result ready');
  const before = await stateOf(c);
  await c.page.click('#directResultBtn');
  await c.page.waitForSelector('.result-panel', { timeout: 30000 });
  const after = await stateOf(c);
  assert(after.phase === 'REVEAL', c.tag + ' 直接查看结算不应改变共享 phase: ' + after.phase);
  assert(after.stageSeq === before.stageSeq, c.tag + ' 直接查看结算不应改变 stageSeq');
  assert(JSON.stringify(after.acts || {}) === JSON.stringify(before.acts || {}), c.tag + ' 直接查看结算不应产生联网 act');
  assert(!('revealSeen' in after), c.tag + ' 不应再下发 revealSeen');
}

async function hostSetSetting(host, members, act, value, predLabel) {
  await host.page.click('[data-act="' + act + '"][data-value="' + value + '"]');
  for (const m of members) {
    await waitFor(() => m.page.evaluate(({ act, value }) => {
      const b = document.querySelector('.seg-btn.is-sel[data-act="' + act + '"]');
      return b ? b.getAttribute('data-value') : null;
    }, { act, value }), v => v === value, m.tag + ' ' + predLabel + ' sync');
  }
  await waitFor(() => host.page.evaluate(() => {
    const b = document.getElementById('startBtn');
    return b && !b.disabled && !/正在/.test(document.getElementById('app').textContent || '');
  }), v => v === true, 'host start enabled after ' + predLabel);
}

async function main() {
  log('启动浏览器');
  const browser = await chromium.launch({ headless: true });
  activeBrowser = browser;

  /* ---------------- A. 着陆页 / 规则 / 视口 ---------------- */
  currentStep = 'A-landing';
  const first = await boot(browser, 'landing', { viewport: { width: 320, height: 700 } });
  await assertNoOverflow(first, '着陆页 320');
  await shot(first, 'landing-320');
  await first.page.click('[data-act="open-rules"]');
  await first.page.waitForSelector('#modalLayer:not([hidden])');
  await waitText(first.page, '#modalPanel', /玩法说明/, 'rules modal');
  await shot(first, 'rules-320');
  await first.page.click('#modalPanel [data-act="modal-close"]');
  await first.page.waitForSelector('#modalLayer[hidden]', { state: 'attached' });
  for (const w of [390, 480]) {
    await first.page.setViewportSize({ width: w, height: 844 });
    await sleep(120);
    await assertNoOverflow(first, '着陆页 ' + w);
  }
  await first.page.close();
  await first.ctx.close();
  log('A 通过');

  /* ---------------- B. 3 人主流程（第一局：词卡 + 无限 + 全部传对） ---------------- */
  currentStep = 'B-waiting';
  const host = await boot(browser, 'host');
  await host.page.waitForSelector('#landingCreateBtn');
  await assertNoOverflow(host, 'host 着陆页');
  const code = await createRoom(host, '小画家');
  await waitText(host.page, '.waiting-tip', /还差\s*2\s*人/, 'host wait tip 2');
  assert(await host.page.isDisabled('#startBtn'), '2 人时不应能开始');

  const inviteUrl = await host.page.textContent('.invite-link');
  assert(inviteUrl.indexOf('?room=' + code) >= 0, '邀请链接异常: ' + inviteUrl);
  const m1 = await joinViaInvite(browser, 'member1', inviteUrl.trim(), code, '阿狸');
  const m2 = await boot(browser, 'member2');
  await m2.page.waitForSelector('#landingJoinBtn');
  await joinManual(m2, code, '小鹿');
  const clients = [host, m1, m2];
  clients.sort((a, b) => a.seat - b.seat);
  const bySeat = {};
  clients.forEach(c => { bySeat[c.seat] = c; });
  const hostC = bySeat[0];
  const mem1 = bySeat[1];
  const mem2 = bySeat[2];

  await waitFor(() => host.page.evaluate(() => {
    const b = document.getElementById('startBtn');
    return b && !b.disabled && b.textContent.trim() === '开始';
  }), v => v === true, 'host can start 3 players');
  await waitText(host.page, '#seatCount', /3\s*\/\s*10/, 'seat count 3');
  await assertNoOverflow(host, '等候室 host 390');
  await shot(host, 'waiting-host');
  await shot(mem1, 'waiting-member');

  // 成员设置只读
  const memDisabled = await mem1.page.evaluate(() => Array.from(document.querySelectorAll('.seg-btn')).map(b => b.disabled));
  assert(memDisabled.length >= 4 && memDisabled.every(Boolean), '成员设置按钮应全部禁用: ' + JSON.stringify(memDisabled));

  // 房主切「无限」，成员同步
  currentStep = 'B-setting';
  await hostSetSetting(hostC, [mem1, mem2], 'setting-timed', 'false', 'timed=false');
  await hostC.page.waitForSelector('.seg-btn.is-sel[data-act="setting-timed"][data-value="false"]');
  log('设置同步通过');

  // 开局
  currentStep = 'B-start';
  await hostC.page.click('#startBtn');
  await waitAllState(clients, s => s.phase === 'PROMPT', 'PROMPT');
  for (const c of clients) await c.page.waitForSelector('.prompt-panel #answerInput', { timeout: 30000 });
  await shot(hostC, 'prompt-host');

  // PROMPT：词卡选择 + 换词 + 全员写「苹果」
  currentStep = 'B-prompt';
  await submitPromptCards(hostC, '苹果', { pickCard: true, reroll: true });
  await submitPromptCards(mem1, '苹果', { pickCard: true, reroll: true });
  await submitPromptCards(mem2, '苹果', { pickCard: true });
  await waitAllState(clients, s => s.phase === 'TASK' && s.step === 1, 'TASK step1 draw');
  for (const c of clients) await c.page.waitForSelector('.draw-panel #draftCanvas', { timeout: 30000 });
  log('PROMPT 完成，进入画画');

  // TASK step1 画画
  currentStep = 'B-draw';
  await assertNoOverflow(hostC, '画画 host');
  await shot(hostC, 'draw-host');
  await drawStroke(hostC.page, 1);
  await waitFor(() => hostC.page.evaluate(() => !document.getElementById('submitDrawBtn').disabled), v => v === true, 'host draw enabled');
  await hostC.page.click('#submitDrawBtn');
  await hostC.page.waitForSelector('.submitted-note', { timeout: 15000 });

  // 成员 1：画一笔后刷新恢复，再画完提交
  await drawStroke(mem1.page, 2);
  await sleep(500);
  await mem1.page.reload({ waitUntil: 'domcontentloaded' });
  await mem1.page.waitForSelector('.draw-panel #draftCanvas', { timeout: 30000 });
  await waitS(mem1, s => s.phase === 'TASK' && s.step === 1, 'restored draw');
  await drawStroke(mem1.page, 3);
  await waitFor(() => mem1.page.evaluate(() => {
    const b = document.getElementById('submitDrawBtn');
    return b && !b.disabled;
  }), v => v === true, 'mem1 draw enabled after reload');
  await mem1.page.click('#submitDrawBtn');
  await mem1.page.waitForSelector('.submitted-note', { timeout: 15000 });

  await drawStroke(mem2.page, 4);
  await waitFor(() => mem2.page.evaluate(() => !document.getElementById('submitDrawBtn').disabled), v => v === true, 'mem2 draw enabled');
  await mem2.page.click('#submitDrawBtn');
  await mem2.page.waitForSelector('.submitted-note', { timeout: 15000 });
  await waitAllState(clients, s => s.phase === 'TASK' && s.step === 2, 'TASK step2 guess');
  for (const c of clients) await c.page.waitForSelector('.guess-panel #answerInput', { timeout: 30000 });
  log('画画完成，进入猜词');

  // TASK step2 猜词
  currentStep = 'B-guess';
  await hostC.page.waitForSelector('.ref-drawing-wrap #prevDrawCanvas', { timeout: 15000 });
  await assertCanvasPainted(hostC.page, '.ref-drawing-wrap #prevDrawCanvas', '猜词参考画');
  await shot(hostC, 'guess-host');
  for (const c of clients) await submitGuess(c, '苹果');
  await waitAllState(clients, s => s.phase === 'REVEAL', 'REVEAL');
  for (const c of clients) await c.page.waitForSelector('.reveal-panel', { timeout: 30000 });
  log('猜词完成，进入独立翻看');

  /* ---------------- REVEAL：各自从自己的本子看起 ---------------- */
  currentStep = 'B-reveal';
  await assertNoOverflow(hostC, '揭晓 host');
  await revealTitleIs(hostC, '小画家 的传话本', 'host own album');
  await revealTitleIs(mem1, '阿狸 的传话本', 'mem1 own album');
  await revealTitleIs(mem2, '小鹿 的传话本', 'mem2 own album');
  await waitText(hostC.page, '.progress-chip', /已看 0\s*\/\s*3 本/, 'host seen 0');
  await waitText(hostC.page, '.round-chip', /第 1 \/ 3 本/, 'host round 1');
  assert(await hostC.page.locator('#revealConfirm #seenBtn').count() === 1, '应有本地下一位按钮');
  assert((await hostC.page.textContent('#seenBtn')).includes('看 阿狸 的作品'), '下一位按钮文案异常: ' + (await hostC.page.textContent('#seenBtn')));
  assert(await hostC.page.locator('#revealConfirm #directResultBtn').count() === 1, '应有直接查看结算按钮');

  // 本机翻页 / 缩放 / 缩略图，不写共享状态
  const seqBefore = (await stateOf(hostC)).stageSeq;
  assert(await hostC.page.isDisabled('#revealPrevBtn'), '第 1 页上一页应禁用');
  await hostC.page.click('#revealNextBtn');
  await waitText(hostC.page, '.reveal-meta', /第 2 \/ 3 页/, 'host page2');
  const seqAfter = (await stateOf(hostC)).stageSeq;
  assert(seqAfter === seqBefore, '翻页不应增加 stageSeq: ' + seqBefore + ' -> ' + seqAfter);
  await shot(hostC, 'reveal-page2-drawing');
  await hostC.page.waitForSelector('.reveal-drawing-wrap');
  await hostC.page.click('.reveal-drawing-wrap');
  await hostC.page.waitForSelector('#zoomLayer');
  await hostC.page.click('.zoom-inner');
  await sleep(250);
  assert(await hostC.page.locator('#zoomLayer').count() === 1, '点击放大内容区不应关闭缩放层');
  await shot(hostC, 'reveal-zoom');
  await hostC.page.mouse.click(16, 16);
  await waitFor(() => hostC.page.evaluate(() => !document.getElementById('zoomLayer')), v => v === true, 'zoom closed');
  await hostC.page.click('#revealNextBtn');
  await waitText(hostC.page, '.reveal-meta', /第 3 \/ 3 页/, 'host page3');
  await waitText(hostC.page, '.reveal-text', /^苹果$/, 'host page3 text');
  assert(await hostC.page.isDisabled('#revealNextBtn'), '最后一页下一页应禁用');
  const thumbCount = await hostC.page.locator('.reveal-panel .thumb').count();
  assert(thumbCount === 3, '缩略图数量异常: ' + thumbCount);
  await hostC.page.locator('.reveal-panel .thumb').first().click();
  await waitText(hostC.page, '.reveal-meta', /第 1 \/ 3 页/, 'host thumb back to page1');

  // 房主点击【看 阿狸 的作品】 -> 本地翻到下一位的本子
  currentStep = 'B-seen';
  await clickSeenNext(hostC, '阿狸 的传话本');
  await waitText(hostC.page, '.progress-chip', /已看 1\s*\/\s*3 本/, 'host seen 1');
  await waitText(hostC.page, '.round-chip', /第 2 \/ 3 本/, 'host round 2');
  // 阿狸本人还停在自己本子的第 1 页，翻页互不影响
  await revealTitleIs(mem1, '阿狸 的传话本', 'mem1 still own album');
  await waitText(mem1.page, '.progress-chip', /已看 0\s*\/\s*3 本/, 'mem1 seen 0');
  await hostC.page.click('#revealNextBtn');
  await waitText(hostC.page, '.reveal-meta', /第 2 \/ 3 页/, 'host album1 page2');
  await waitText(mem1.page, '.reveal-meta', /第 1 \/ 3 页/, 'mem1 independent page1');

  await clickSeenNext(hostC, '小鹿 的传话本');
  await waitText(hostC.page, '.progress-chip', /已看 2\s*\/\s*3 本/, 'host seen 2');
  await clickSeenNext(hostC, null);
  await hostC.page.waitForSelector('#nextRoundBtn', { timeout: 15000 });
  await waitText(hostC.page, '.phase-chip', /全场结果/, 'host local result phase chip');
  await waitText(hostC.page, '.progress-chip', /传到 3\s*\/\s*3 本/, 'host local result progress');
  assert(await hostC.page.locator('.reveal-waiting').count() === 0, '本地结算不应出现等待面板');
  await shot(hostC, 'result-local-host');

  // 阿狸按顺序看：自己 -> 小鹿 -> 小画家 -> 最后一下直接进入本地结算
  currentStep = 'B-reveal-mem1';
  await clickSeenNext(mem1, '小鹿 的传话本');
  await clickSeenNext(mem1, '小画家 的传话本');
  await clickSeenNext(mem1, null);
  assert(await mem1.page.locator('#nextRoundBtn').count() === 0, '成员本地结算不应有再来一局');
  assert(await mem1.page.locator('.member-wait').count() === 1, '成员本地结算应显示等房主');

  // 小鹿最后看完 -> 本地直接进入结算，共享阶段始终是 REVEAL
  currentStep = 'B-reveal-mem2';
  await revealTitleIs(mem2, '小鹿 的传话本', 'mem2 own album before seen');
  await clickSeenNext(mem2, '小画家 的传话本');
  await clickSeenNext(mem2, '阿狸 的传话本');
  assert((await stateOf(mem2)).phase === 'REVEAL', '最后一人看完前仍应为 REVEAL');
  await clickSeenNext(mem2, null);

  /* ---------------- 全场结果（本地结算，共享阶段仍为 REVEAL） ---------------- */
  currentStep = 'B-result';
  for (const c of clients) {
    await c.page.waitForSelector('.result-panel', { timeout: 30000 });
    const st = await stateOf(c);
    assert(st.phase === 'REVEAL', c.tag + ' 本地结算时共享 phase 仍应为 REVEAL: ' + st.phase);
    assert(st.stageSeq === seqBefore, c.tag + ' 本地翻看不应推进 stageSeq: ' + st.stageSeq + ' vs ' + seqBefore);
    assert(!('revealSeen' in st), c.tag + ' 不应存在 revealSeen');
    assert(!st.result, c.tag + ' 不应存在共享 result');
    assert(Object.keys(st.acts || {}).length === 0, c.tag + ' REVEAL 不应残留联网 act');
  }
  await assertNoOverflow(hostC, 'RESULT host');
  await shot(hostC, 'result-host');
  await shot(mem1, 'result-member');
  const res = await hostC.page.evaluate(() => ({
    headline: (document.querySelector('.result-headline') || {}).textContent || '',
    subline: (document.querySelector('.result-subline') || {}).textContent || '',
    mvp: (document.querySelector('.award-card.is-mvp') || {}).textContent || '',
    ranks: Array.from(document.querySelectorAll('.rank-row')).map(r => r.textContent.replace(/\s+/g, ' ').trim()),
    details: Array.from(document.querySelectorAll('.rank-row details')).map(d => d.textContent.replace(/\s+/g, ' ').trim()),
    books: Array.from(document.querySelectorAll('.book-item')).map(b => b.textContent.replace(/\s+/g, ' ').trim()),
    nextRound: !!document.getElementById('nextRoundBtn'),
    hint: Array.from(document.querySelectorAll('.hint-strip')).map(x => x.textContent),
  }));
  assert(res.headline === '全都传到了', 'RESULT 标题异常: ' + res.headline);
  assert(res.subline === '你们是不是会读心', 'RESULT 副标题异常: ' + res.subline);
  assert(/全场 MVP：.*小画家.*阿狸.*小鹿.*（3 分）/.test(res.mvp), '全场 MVP 异常: ' + res.mvp);
  assert(res.ranks.length === 3 && res.ranks.every(t => /3\s*分/.test(t)), '积分榜异常: ' + JSON.stringify(res.ranks));
  assert(res.details.length === 3 && res.details.every(t => /猜得准\s*1.*画得传神\s*1.*保真收尾\s*1/.test(t)), '分项得分异常: ' + JSON.stringify(res.details));
  assert(res.books.length === 3 && res.books.every(t => /居然传到了/.test(t)), '书架异常: ' + JSON.stringify(res.books));
  assert(res.nextRound === true, '房主应有再来一局按钮');
  const memResult = await mem1.page.evaluate(() => ({
    nextRound: !!document.getElementById('nextRoundBtn'),
    wait: (document.querySelector('.member-wait') || {}).textContent || '',
    hint: (document.querySelector('.hint-strip') || {}).textContent || '',
  }));
  assert(memResult.nextRound === false, '成员不应有再来一局按钮');
  assert(/等房主开下一局，点开本子可以存图/.test(memResult.wait), '成员结果等待文案异常: ' + memResult.wait);
  assert(/看完就回房间，喜欢的本子先点开存图/.test(memResult.hint), '结果提示异常: ' + memResult.hint);

  // 分项展开
  await hostC.page.locator('.rank-row details summary').first().click();
  await sleep(120);
  await shot(hostC, 'result-detail-open');

  /* ---------------- 本子查看器 + 存长图 ---------------- */
  currentStep = 'B-viewer';
  await mem1.page.locator('.book-item').first().click();
  await mem1.page.waitForSelector('#viewerLayer .viewer-panel');
  const vTitle = await mem1.page.textContent('#viewerTitle');
  assert(/^小画家的传话本/.test(vTitle) && /居然传到了/.test(vTitle) && /3 页/.test(vTitle), '查看器标题异常: ' + vTitle);
  await shot(mem1, 'viewer-page1');
  assert(await mem1.page.isDisabled('#viewerPrevBtn'), '查看器第 1 页上一页应禁用');
  await mem1.page.click('#viewerNextBtn');
  await waitText(mem1.page, '#viewerPages .reveal-meta', /第 2 \/ 3 页/, 'viewer page2');
  await mem1.page.waitForSelector('#viewerCanvas');
  await mem1.page.click('#viewerNextBtn');
  await waitText(mem1.page, '#viewerPages .reveal-meta', /第 3 \/ 3 页/, 'viewer page3');
  await waitText(mem1.page, '#viewerPages .reveal-text', /^苹果$/, 'viewer page3 text');
  assert(await mem1.page.isDisabled('#viewerNextBtn'), '查看器最后一页下一页应禁用');
  await mem1.page.locator('#viewerPages .thumb').nth(1).click();
  await waitText(mem1.page, '#viewerPages .reveal-meta', /第 2 \/ 3 页/, 'viewer thumb page2');
  await mem1.page.click('#viewerPages .reveal-drawing-wrap');
  await mem1.page.waitForSelector('#zoomLayer');
  await mem1.page.mouse.click(16, 16);
  await waitFor(() => mem1.page.evaluate(() => !document.getElementById('zoomLayer')), v => v === true, 'viewer zoom closed');

  const dlPromise = mem1.page.waitForEvent('download', { timeout: 30000 });
  await mem1.page.click('#viewerLayer [data-act="download-book"]');
  const dl = await dlPromise;
  const dlName = dl.suggestedFilename();
  assert(/^传情画意-小画家的传话本-\d{8}-\d{6}\.png$/.test(dlName), '长图文件名异常: ' + dlName);
  const pngPath = path.join(SHOTS, 'book-long.png');
  await dl.saveAs(pngPath);
  const pngBuf = fs.readFileSync(pngPath);
  assert(pngBuf.length > 30000, '长图文件过小: ' + pngBuf.length);
  assert(pngBuf[0] === 0x89 && pngBuf[1] === 0x50 && pngBuf[2] === 0x4e && pngBuf[3] === 0x47, '长图不是 PNG');
  log('长图导出成功 ' + pngBuf.length + ' bytes');
  await mem1.page.click('#viewerLayer [data-act="viewer-close"]');
  await waitFor(() => mem1.page.evaluate(() => !document.getElementById('viewerLayer')), v => v === true, 'viewer closed');
  await mem1.page.locator('.book-item').first().waitFor({ state: 'visible' });

  /* ---------------- 再来一局：等待室 → 自由出题 + 限时 → 跑偏局 ---------------- */
  currentStep = 'B-next-round';
  await hostC.page.click('#nextRoundBtn');
  for (const c of clients) {
    await c.page.waitForSelector('.screen.waiting', { timeout: 30000 });
  }
  // 房主切自由出题 + 限时 90 秒
  currentStep = 'C-setting';
  await hostSetSetting(hostC, [mem1, mem2], 'setting-word', 'free', 'wordMode=free');
  await hostSetSetting(hostC, [mem1, mem2], 'setting-timed', 'true', 'timed=true');
  // 房间号不变
  const code2 = (await hostC.page.textContent('.screen.waiting .room-code')).trim();
  assert(code2 === code, '再来一局后房间号变化: ' + code2);

  /* ---------------- 第二局：自由出题 + 限时 + 一册跑偏 ---------------- */
  currentStep = 'C-start';
  await hostC.page.click('#startBtn');
  await waitAllState(clients, s => s.phase === 'PROMPT' && s.gameNo >= 2, 'round2 PROMPT');
  for (const c of clients) await c.page.waitForSelector('.prompt-panel #answerInput', { timeout: 30000 });
  const hasWordArea = await hostC.page.locator('#wordArea').count();
  assert(hasWordArea === 0, '自由出题不应显示词卡');
  const timerShown = await hostC.page.evaluate(() => {
    const el = document.getElementById('timerBox');
    return !!el && /[0-9]/.test(el.textContent || '');
  });
  assert(timerShown, '限时模式应显示倒计时');
  await assertNoOverflow(hostC, '第二局 PROMPT');
  await shot(hostC, 'prompt2-free-timed');

  // 空白不可提交
  await hostC.page.fill('#answerInput', '   ');
  await sleep(120);
  assert(await hostC.page.isDisabled('#submitWordBtn'), '空白内容不应允许提交');
  await hostC.page.fill('#answerInput', '苹果');
  await waitFor(() => hostC.page.evaluate(() => !document.getElementById('submitWordBtn').disabled), v => v === true, 'round2 host prompt enabled');
  await hostC.page.click('#submitWordBtn');
  await hostC.page.waitForSelector('.submitted-note', { timeout: 15000 });
  await mem1.page.waitForSelector('#answerInput', { state: 'visible' });
  await mem1.page.fill('#answerInput', '香蕉');
  await waitFor(() => mem1.page.evaluate(() => !document.getElementById('submitWordBtn').disabled), v => v === true, 'round2 mem1 prompt enabled');
  await mem1.page.click('#submitWordBtn');
  await mem1.page.waitForSelector('.submitted-note', { timeout: 15000 });
  await mem2.page.waitForSelector('#answerInput', { state: 'visible' });
  await mem2.page.fill('#answerInput', '西瓜');
  await waitFor(() => mem2.page.evaluate(() => !document.getElementById('submitWordBtn').disabled), v => v === true, 'round2 mem2 prompt enabled');
  await mem2.page.click('#submitWordBtn');
  await mem2.page.waitForSelector('.submitted-note', { timeout: 15000 });
  await waitAllState(clients, s => s.phase === 'TASK' && s.step === 1, 'round2 TASK draw');
  for (const c of clients) await c.page.waitForSelector('.draw-panel #draftCanvas', { timeout: 30000 });

  currentStep = 'C-draw';
  for (const c of clients) {
    await drawStroke(c.page, c.seat + 5);
    await waitFor(() => c.page.evaluate(() => {
      const b = document.getElementById('submitDrawBtn');
      return b && !b.disabled;
    }), v => v === true, c.tag + ' round2 draw enabled');
    await c.page.click('#submitDrawBtn');
    await c.page.waitForSelector('.submitted-note', { timeout: 15000 });
  }
  await waitAllState(clients, s => s.phase === 'TASK' && s.step === 2, 'round2 TASK guess');
  for (const c of clients) await c.page.waitForSelector('.guess-panel #answerInput', { timeout: 30000 });

  currentStep = 'C-guess';
  // seat0 猜 album1(香蕉) 正确；seat1 猜 album2(西瓜) 正确；seat2 猜 album0 写成「梨」
  const guessPlans = [['香蕉', '香蕉'], ['西瓜', '西瓜'], ['苹果', '梨']];
  for (const c of clients) {
    const plan = guessPlans[c.seat];
    await submitGuess(c, plan[1]);
    log('seat' + c.seat + ' 猜:' + plan[1]);
    // 存下预期间接验证用
    c._round2Guess = plan;
  }
  await waitAllState(clients, s => s.phase === 'REVEAL', 'round2 REVEAL');
  for (const c of clients) await c.page.waitForSelector('.reveal-panel', { timeout: 30000 });

  // 各自先看到自己的本子
  currentStep = 'C-reveal';
  await revealTitleIs(hostC, '小画家 的传话本', 'round2 host own album');
  await revealTitleIs(mem1, '阿狸 的传话本', 'round2 mem1 own album');
  await revealTitleIs(mem2, '小鹿 的传话本', 'round2 mem2 own album');

  // 房主直接查看结算：立即本地进入全场结果页，共享阶段仍是 REVEAL
  const seqRound2 = (await stateOf(hostC)).stageSeq;
  await clickDirectResult(hostC);
  await waitFor(() => hostC.page.evaluate(() => {
    const el = document.querySelector('.progress-chip');
    return !!(el && /传到 2\s*\/\s*3 本/.test(el.textContent || ''));
  }), v => v === true, 'host direct result progress');
  const early = await hostC.page.evaluate(() => ({
    screenResult: !!document.querySelector('.screen.result'),
    headline: (document.querySelector('.result-headline') || {}).textContent || '',
    note: (document.querySelector('.result-panel .member-note') || {}).textContent || '',
    nextRound: !!document.getElementById('nextRoundBtn'),
    books: document.querySelectorAll('.book-item').length,
    phaseChip: (document.querySelector('.phase-chip') || {}).textContent || '',
    progress: (document.querySelector('.progress-chip') || {}).textContent || '',
  }));
  assert(early.screenResult, '直接查看结算应进入结果页');
  assert(early.headline === '3 本传到了 2 本', '提前结果标题异常: ' + early.headline);
  assert(early.note === '', '本地结算不应出现提前等待提示: ' + early.note);
  assert(early.nextRound === true, '本地结算房主应有再来一局按钮');
  assert(early.books === 3, '提前结果书架数量异常: ' + early.books);
  assert(/全场结果/.test(early.phaseChip), '提前结果阶段标签异常: ' + early.phaseChip);
  assert(/传到 2\s*\/\s*3 本/.test(early.progress), '提前结果进度异常: ' + early.progress);
  const hostStateAfterDirect = await stateOf(hostC);
  assert(hostStateAfterDirect.phase === 'REVEAL', '直接查看结算后共享阶段应仍为 REVEAL: ' + hostStateAfterDirect.phase);
  assert(hostStateAfterDirect.stageSeq === seqRound2, '直接查看结算不应推进 stageSeq');
  assert(!('revealSeen' in hostStateAfterDirect), '直接查看结算不应写入 revealSeen');
  await assertNoOverflow(hostC, '本地结算 host');
  await shot(hostC, 'result-local-host-2');

  // 阿狸按顺序看完 3 本（自己 -> 小鹿 -> 小画家）-> 最后一下直接进入本地结算
  currentStep = 'C-reveal-mem1';
  await clickSeenNext(mem1, '小鹿 的传话本');
  await clickSeenNext(mem1, '小画家 的传话本');
  await waitText(mem1.page, '.reveal-text', /^苹果$/, 'mem1 sees offtrack album original');
  await clickSeenNext(mem1, null);
  const earlyMem = await mem1.page.evaluate(() => ({
    note: (document.querySelector('.result-panel .member-note') || {}).textContent || '',
    nextRound: !!document.getElementById('nextRoundBtn'),
    memberWait: !!document.querySelector('.result-panel .member-wait'),
    books: document.querySelectorAll('.book-item').length,
    headline: (document.querySelector('.result-headline') || {}).textContent || '',
  }));
  assert(earlyMem.note === '', '成员本地结算不应出现提前等待提示: ' + earlyMem.note);
  assert(earlyMem.nextRound === false && earlyMem.memberWait === true && earlyMem.books === 3, '成员提前结果异常: ' + JSON.stringify(earlyMem));
  assert(earlyMem.headline === '3 本传到了 2 本', '成员本地结算标题异常: ' + earlyMem.headline);
  const mem1StateAfter = await stateOf(mem1);
  assert(mem1StateAfter.phase === 'REVEAL' && mem1StateAfter.stageSeq === seqRound2 && !('revealSeen' in mem1StateAfter), '成员本地结算不应改动共享状态');
  await shot(mem1, 'result-local-member-2');

  // 小鹿最后看完 -> 本机直接进入最终结算，共享阶段仍是 REVEAL
  currentStep = 'C-reveal-mem2';
  await revealTitleIs(mem2, '小鹿 的传话本', 'round2 mem2 own album before seen');
  await clickSeenNext(mem2, '小画家 的传话本');
  await waitText(mem2.page, '.reveal-text', /^苹果$/, 'mem2 sees offtrack album original');
  await clickSeenNext(mem2, '阿狸 的传话本');
  await waitText(mem2.page, '.reveal-text', /^香蕉$/, 'mem2 sees success album original');
  assert((await stateOf(mem2)).phase === 'REVEAL', '第二局最后一人看完前仍应为 REVEAL');
  await clickSeenNext(mem2, null);

  currentStep = 'C-result';
  for (const c of clients) {
    await c.page.waitForSelector('.result-panel', { timeout: 30000 });
    const st = await stateOf(c);
    assert(st.phase === 'REVEAL', c.tag + ' 第二局本地结算共享 phase 应为 REVEAL: ' + st.phase);
    assert(st.stageSeq === seqRound2, c.tag + ' 第二局本地翻看不应推进 stageSeq');
    assert(!('revealSeen' in st), c.tag + ' 第二局不应存在 revealSeen');
    assert(!st.result, c.tag + ' 第二局不应存在共享 result');
    assert(Object.keys(st.acts || {}).length === 0, c.tag + ' 第二局 REVEAL 不应残留联网 act');
  }
  await hostC.page.waitForSelector('#nextRoundBtn', { timeout: 15000 });
  assert(await mem1.page.locator('#nextRoundBtn').count() === 0, '最终结算时成员不应有再来一局');
  assert(await mem2.page.locator('.member-wait').count() === 1, '最终结算时成员应显示等待房主');
  await assertNoOverflow(hostC, '第二局 RESULT');
  await shot(hostC, 'result-mixed');
  const res2 = await hostC.page.evaluate(() => ({
    headline: (document.querySelector('.result-headline') || {}).textContent || '',
    subline: (document.querySelector('.result-subline') || {}).textContent || '',
    mvp: (document.querySelector('.award-card.is-mvp') || {}).textContent || '',
    ranks: Array.from(document.querySelectorAll('.rank-row')).map(r => r.textContent.replace(/\s+/g, ' ').trim()),
    books: Array.from(document.querySelectorAll('.book-item')).map(b => b.textContent.replace(/\s+/g, ' ').trim()),
    none: !!document.querySelector('.award-row + .hint-strip'),
  }));
  assert(res2.headline === '3 本传到了 2 本', '混合结果标题异常: ' + res2.headline);
  assert(res2.subline === '跑偏的才最好笑', '混合结果副标题异常: ' + res2.subline);
  assert(/全场 MVP：.*小画家.*阿狸.*小鹿.*（2 分）/.test(res2.mvp), '混合 MVP 异常: ' + res2.mvp);
  assert(res2.ranks.length === 3 && res2.ranks.every(t => /2\s*分/.test(t)), '混合积分榜异常: ' + JSON.stringify(res2.ranks));
  assert(res2.books.length === 3 && /跑偏了/.test(res2.books[0]) && /居然传到了/.test(res2.books[1]) && /居然传到了/.test(res2.books[2]), '混合书架异常: ' + JSON.stringify(res2.books));
  assert(res2.none === false, '有奖项时不应出现谁都没拿奖提示');

  // 混合局本子查看器：跑偏册的页内标记
  currentStep = 'C-viewer';
  await hostC.page.locator('.book-item').first().click();
  await hostC.page.waitForSelector('#viewerLayer .viewer-panel');
  await waitText(hostC.page, '#viewerPages .point-mark', /未命中/, 'mixed viewer page1 mark');
  await hostC.page.click('#viewerNextBtn');
  await waitText(hostC.page, '#viewerPages .reveal-meta', /第 2 \/ 3 页/, 'mixed viewer page2');
  await waitText(hostC.page, '#viewerPages .point-mark', /没传到位/, 'mixed viewer page2 mark');
  await shot(hostC, 'viewer-offtrack-page2');
  await hostC.page.click('#viewerNextBtn');
  await waitText(hostC.page, '#viewerPages .reveal-meta', /第 3 \/ 3 页/, 'mixed viewer page3');
  await waitText(hostC.page, '#viewerPages .point-mark', /未命中/, 'mixed viewer page3 mark');
  await hostC.page.click('#viewerLayer [data-act="viewer-close"]');
  await waitFor(() => hostC.page.evaluate(() => !document.getElementById('viewerLayer')), v => v === true, 'mixed viewer closed');

  /* ---------------- D. 成员离席 / 房主结束回等候室 ---------------- */
  currentStep = 'D-leave';
  await mem1.page.click('#menuToggleBtn');
  await mem1.page.waitForSelector('#menuPop');
  await mem1.page.click('#menuPop [data-act="open-leave"]');
  await mem1.page.waitForSelector('#modalLayer:not([hidden])');
  await mem1.page.click('#confirmYesBtn');
  await mem1.page.waitForSelector('.screen.landing', { timeout: 30000 });
  log('成员离席回首页通过');

  // 房主结束本局 → 二次点击确认 → 回到等候室（剩余成员同步）
  await hostC.page.click('#menuToggleBtn');
  await hostC.page.waitForSelector('#menuPop');
  await hostC.page.click('#menuPop [data-act="menu-end"]');
  await waitText(hostC.page, '#menuPop [data-act="menu-end"]', /再点一下/, 'end game armed');
  await hostC.page.click('#menuPop [data-act="menu-end"]');
  await hostC.page.waitForSelector('.screen.waiting', { timeout: 30000 });
  await mem2.page.waitForSelector('.screen.waiting', { timeout: 30000 });
  await waitText(hostC.page, '#seatCount', /2\s*\/\s*10/, 'seat count after leave');
  await shot(hostC, 'waiting-after-end');

  log('全部流程通过；问题数=' + problems.length);
  await browser.close();
}

main().catch(async (err) => {
  console.error('\n[E2E FAIL] step=' + currentStep + '\n' + (err && err.stack || err));
  if (problems.length) {
    console.error('problems=' + JSON.stringify(problems, null, 2).slice(0, 6000));
  }
  for (const c of ALL_CLIENTS) {
    try { await shot(c, 'fail-' + c.tag); } catch (e) {}
    try {
      const dbg = await c.page.evaluate(() => {
        const s = window.CQR && CQR.getState && CQR.getState();
        return {
          url: location.href,
          screen: s ? {
            phase: s.phase, step: s.step, stageSeq: s.stageSeq, order: s.order, names: s.names,
            acts: s.acts, result: s.result,
            localProgress: (document.querySelector('.progress-chip') || {}).textContent || '',
            seenLabel: (document.getElementById('seenBtn') || {}).textContent || '',
            hasResultPanel: !!document.querySelector('.result-panel'),
            albums: (s.albums || []).map(a => ({
              owner: a.owner,
              pages: (a.pages || []).map(p => p ? { author: p.author, missing: p.missing, text: p.text, strokes: p.drawing && p.drawing.strokes ? p.drawing.strokes.length : null } : null),
            })),
          } : null,
          seat: window.CQN && CQN.getSeat && CQN.getSeat(),
          view: window.CQN && CQN.getRoomView && CQN.getRoomView && CQN.getRoomView(),
          appText: (document.getElementById('app') && document.getElementById('app').textContent || '').replace(/\s+/g, ' ').slice(0, 1200),
        };
      }).catch(e => ({ err: e.message }));
      console.error('--- ' + c.tag + ' ---\n' + JSON.stringify(dbg).slice(0, 3000));
    } catch (e) {}
  }
  try { if (activeBrowser) await activeBrowser.close(); } catch (e) {}
  process.exit(1);
});
