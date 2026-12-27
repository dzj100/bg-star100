/**
 * 冒牌艺术家闯纽约 · 端到端联机测试（Playwright / Chromium / 390x844 移动视口）
 *
 * 依赖：项目根 node_modules 里的 playwright
 * 运行：node fake-artist/test-e2e.js
 * 前置：node take-time/serve.js 在 8123 端口服务项目根
 *
 * 覆盖：
 *  A 着陆页 / 规则弹层 + 320·390·480 无横向溢出（含等候室）
 *  B 3 人主流程（真实 Supabase）：
 *    建房 / 邀请链接加入 / 2 人不可开局 / 房主切主题成员只读同步 / 开局按所选主题抽词 /
 *    题牌查看（真画家可看、伪画家只看 ?）/ 草稿不可见 / 刷新恢复且草稿丢失 /
 *    清空重画 / 提交同步 / 非当前不可画 / 跳过 / 6 笔后讨论 / 仅房主开始投票 / 不可投自己 /
 *    伪画家被抓 → 最后观察 → 输入猜题（猜错 caught-wrong）→ 结算 / 看看画作 / 局部 DOM 稳定 /
 *    再来一局 → 选新主题 → gameNo+1 → 全跳过 → 投票打平（tie）/
 *    再来一局 → 全跳过 → 抓伪画家 → 猜中（caught-guessed）/
 *    再来一局 → 全跳过 → 投出真画家（not-caught）/
 *    再来一局 → 伪画家中途离席（fake-left）→ 房主离开 → 成员状态页 → 回首页
 *  C 房主「结束本局」二次确认（取消 / 确认回到等候室，gameNo 保留）
 *  D 4 人离席：当前玩家离席自动跳过 / 投票中成员离席后的自动计票 / 房主离开状态页
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:8123/fake-artist/index.html';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEW = { width: 390, height: 844 };
const problems = [];
const ALL_CLIENTS = [];
let shotSeq = 0;

function rand() { return String(Math.floor(Math.random() * 9000) + 1000); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function waitFor(fn, pred, label, timeout) {
  const t0 = Date.now();
  const limit = timeout || 30000;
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
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const logs = [];
  page.on('pageerror', e => problems.push({ tag, kind: 'pageerror', text: e.message }));
  page.on('console', m => {
    if (process.env.E2E_LOGS) {
      logs.push(Date.now() + ' ' + m.type() + ' ' + m.text().slice(0, 500));
      if (logs.length > 400) logs.shift();
    }
    if (m.type() === 'error') problems.push({ tag, kind: 'console', text: m.text().slice(0, 300) });
  });
  page.on('response', res => {
    if (res.status() >= 400) {
      problems.push({ tag, kind: 'http', text: res.status() + ' ' + res.url().slice(0, 200) });
    }
  });
  page.on('dialog', d => d.accept());
  const c = { ctx, page, tag, seat: null, logs };
  ALL_CLIENTS.push(c);
  return c;
}

async function shot(cOrPage, name) {
  shotSeq += 1;
  const page = cOrPage.page || cOrPage;
  const file = path.join(SHOTS, 'e2e-' + String(shotSeq).padStart(2, '0') + '-' + name + '.png');
  await page.screenshot({ path: file });
  return file;
}

async function assertNoOverflow(page, label) {
  const m = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    win: window.innerWidth,
  }));
  assert(m.doc <= m.win + 1 && m.body <= m.win + 1, label + ' 出现横向溢出: ' + JSON.stringify(m));
}

async function boot(browser, tag, opts) {
  const c = await newClient(browser, tag, opts);
  await c.page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await c.page.waitForSelector('.screen.landing', { timeout: 30000 });
  await c.page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 15000 });
  return c;
}

async function stateOf(c) {
  return c.page.evaluate(() => (window.FAR && FAR.getState && FAR.getState()) || null);
}
function waitS(c, pred, label, timeout) {
  return waitFor(() => stateOf(c), s => !!s && pred(s), (c.tag || '') + ' ' + label, timeout);
}
async function curSeatOf(c) {
  return c.page.evaluate(() => {
    const s = window.FAR && FAR.getState && FAR.getState();
    return s && s.phase === 'draw' && window.FAGame ? FAGame.currentSeat(s) : null;
  });
}
async function waitText(page, sel, re, label, timeout) {
  const t = await waitFor(() => page.textContent(sel), v => re.test(String(v || '')), label, timeout);
  return String(t || '');
}
function clientBySeat(clients, seat) {
  return clients.find(c => c.seat === seat) || null;
}

async function createRoom(c, name) {
  const p = c.page;
  await p.click('[data-act="open-create"]');
  await p.waitForSelector('#createName');
  await p.fill('#createName', name);
  await p.click('#sheetPanel [data-act="create-submit"]');
  await p.waitForSelector('.screen.waiting .room-code', { timeout: 30000 });
  const code = (await p.textContent('.screen.waiting .room-code')).trim();
  assert(/^\d{4}$/.test(code), '房间号异常: ' + code);
  c.seat = await p.evaluate(() => FAN.getSeat());
  assert(c.seat === 0, '房主座位应为 0，实际 ' + c.seat);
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
  c.seat = await p.evaluate(() => FAN.getSeat());
  assert(typeof c.seat === 'number', '加入后未拿到座位');
}

async function joinViaInvite(c, url, code, name) {
  const p = c.page;
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.screen.landing', { timeout: 30000 });
  await p.waitForSelector('#joinCode', { state: 'visible', timeout: 15000 });
  const pre = await p.inputValue('#joinCode');
  assert(pre === code, '邀请链接未预填房间号: ' + pre + ' vs ' + code);
  await p.fill('#joinName', name);
  await p.click('#sheetPanel [data-act="join-submit"]');
  await p.waitForSelector('.screen.waiting', { timeout: 30000 });
  c.seat = await p.evaluate(() => FAN.getSeat());
  assert(typeof c.seat === 'number', '邀请加入后未拿到座位');
}

async function drawStroke(page) {
  const box = await page.locator('#draftCanvas').boundingBox();
  assert(box && box.width > 20 && box.height > 20, '画布尺寸异常: ' + JSON.stringify(box));
  const x0 = box.x + box.width * 0.22, y0 = box.y + box.height * 0.32;
  const x1 = box.x + box.width * 0.74, y1 = box.y + box.height * 0.66;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10);
  }
  await page.mouse.up();
  await sleep(120);
}

async function waitAllInGame(clients, label) {
  for (const c of clients) {
    try {
      await c.page.waitForSelector('.screen.game', { timeout: 30000 });
      await waitS(c, s => !!s && s.phase && s.phase !== 'waiting', (label || '') + ' in game');
    } catch (err) {
      const dbg = await c.page.evaluate(() => ({
        screen: document.getElementById('app') && document.getElementById('app').dataset.screen,
        seat: FAN.getSeat(),
        view: FAN.getRoomView(),
        state: FAR.getState(),
        action: (document.getElementById('actionCard') || {}).textContent,
        startBtn: document.getElementById('startBtn') ? { disabled: document.getElementById('startBtn').disabled, text: document.getElementById('startBtn').textContent } : null,
      })).catch(e => ({ err: e.message }));
      throw new Error('waitAllInGame failed on ' + c.tag + ' label=' + (label || '') + ' dbg=' + JSON.stringify(dbg).slice(0, 4000));
    }
  }
}

async function waitAllWaiting(clients) {
  for (const c of clients) {
    await c.page.waitForSelector('.screen.waiting', { timeout: 30000 });
  }
}

async function hostPickTheme(host, members, cat, catName) {
  await host.page.click('[data-act="pick-theme"][data-v="' + cat + '"]');
  for (const m of members) {
    await waitText(m.page, '#themeSummary', new RegExp('本局主题：' + catName), 'theme sync ' + catName);
  }
  await waitFor(
    () => host.page.evaluate(() => {
      const v = FAN.getRoomView();
      return v && v.pending && v.pending.category;
    }),
    c => c === cat,
    'host pending category ' + cat
  );
}

async function startGame(host, clients, expect) {
  await waitFor(
    () => host.page.evaluate(() => { const b = document.getElementById('startBtn'); return b && !b.disabled; }),
    v => v === true,
    'start enabled'
  );
  const label = expect || 'start';
  await host.page.click('#startBtn');
  const checks = clients.map(c => (async () => {
    const st = await waitS(c, s => !!s && s.phase === 'draw', label + ' draw state');
    const nm = await c.page.evaluate(() => {
      const cur = FAR.getState();
      return FAGame.nameOf(cur, FAGame.seatAtTurn(cur, 0));
    });
    const expected = '由 ' + nm + ' 第一个绘画';
    await waitFor(
      () => c.page.evaluate(() => Array.from(document.querySelectorAll('.toast')).map(t => t.textContent)),
      arr => Array.isArray(arr) && arr.indexOf(expected) >= 0,
      (c.tag || '') + ' ' + label + ' start toast: ' + expected,
      10000
    );
    return st;
  })());
  await waitAllInGame(clients, label);
  const states = await Promise.all(checks);
  const s = states[0];
  for (let i = 0; i < states.length; i++) {
    const st = states[i];
    assert(st.order.indexOf(st.startSeat) >= 0, 'startSeat 不在 order 内: ' + st.startSeat + ' ' + JSON.stringify(st.order));
    assert(st.startSeat === s.startSeat, '各端 startSeat 不一致: ' + st.startSeat + ' vs ' + s.startSeat);
  }
  const cur = await curSeatOf(host);
  assert(cur === s.startSeat, '首回合当前座位应等于 startSeat: ' + cur + ' vs ' + s.startSeat);
  return s;
}

async function skipWholeDraw(host, clients) {
  let guard = 0;
  while (guard++ < 40) {
    const s = await stateOf(host);
    if (!s || s.phase !== 'draw') break;
    const cur = await curSeatOf(host);
    if (cur === null || cur === undefined) { await sleep(200); continue; }
    if (process.env.E2E_DEBUG) console.log('[skip] iter', guard, 'turn', s.turn, 'cur', cur, 'ts', Date.now());
    const c = clientBySeat(clients, cur);
    if (!c || !c.ctx || c.page.isClosed()) { await sleep(250); continue; }
    try {
      await c.page.waitForSelector('#skipTurnBtn', { state: 'visible', timeout: 20000 });
    } catch (err) {
      const dbg = {};
      dbg.cur = cur;
      dbg.hostState = await stateOf(host);
      for (const x of clients) {
        if (!x.ctx || x.page.isClosed()) continue;
        dbg[x.tag] = await x.page.evaluate(() => ({
          seat: FAN.getSeat(),
          phase: FAR.getState() && FAR.getState().phase,
          turn: FAR.getState() && FAR.getState().turn,
          action: (document.getElementById('actionCard') || {}).textContent,
          btns: Array.from(document.querySelectorAll('#actionCard button')).map(b => b.id + ':' + b.textContent),
        })).catch(e => 'ERR ' + e.message);
      }
      throw new Error('skipWholeDraw wait skip failed: ' + JSON.stringify(dbg));
    }
    const prevTurn = s.turn;
    await c.page.click('#skipTurnBtn');
    if (process.env.E2E_DEBUG) console.log('[skip] clicked by', cur, 'prevTurn', prevTurn, 'ts', Date.now());
    try {
      await waitS(host, st => st.phase !== 'draw' || st.turn > prevTurn || (st.departed || []).length > 0 && st.turn >= prevTurn, 'skip advances', 20000);
    } catch (err) {
      const dbg = { prevTurn, cur, host: await stateOf(host) };
      for (const x of clients) {
        if (!x.ctx || x.page.isClosed()) continue;
        dbg[x.tag] = await x.page.evaluate(() => {
          const st = FAR.getState();
          return {
            seat: FAN.getSeat(),
            phase: st && st.phase,
            turn: st && st.turn,
            acts: st && st.acts,
            cur: st && FAGame.currentSeat(st),
            action: (document.getElementById('actionCard') || {}).textContent,
            btns: Array.from(document.querySelectorAll('#actionCard button')).map(b => b.id + ':' + b.textContent),
          };
        }).catch(e => 'ERR ' + e.message);
      }
      throw new Error('skipWholeDraw: ' + err.message + ' dbg=' + JSON.stringify(dbg).slice(0, 4000));
    }
  }
  return waitS(host, st => st.phase === 'discuss', 'draw -> discuss');
}

async function hostStartVote(host, clients) {
  for (let i = 0; i < 8; i++) {
    const s = await stateOf(host);
    if (s && s.phase === 'vote') break;
    if (s && s.phase === 'discuss') {
      const btn = host.page.locator('[data-act="start-vote"]');
      if ((await btn.count()) && await btn.isVisible()) {
        await sleep(220);
        try { await btn.click({ timeout: 3000 }); } catch (e) { /* retry */ }
      }
    }
    await sleep(300);
  }
  for (const c of clients) {
    await waitS(c, s => !!s && s.phase === 'vote', 'enter vote');
  }
}

async function clickBeginGuess(fakeClient) {
  for (let i = 0; i < 8; i++) {
    const s = await stateOf(fakeClient);
    if (s && s.phase === 'guess') return;
    if (s && s.phase === 'observe') {
      const btn = fakeClient.page.locator('[data-act="begin-guess"]');
      if ((await btn.count()) && await btn.isVisible()) {
        await sleep(220);
        try { await btn.click({ timeout: 3000 }); } catch (e) { /* retry */ }
      }
    }
    await sleep(300);
  }
  await waitS(fakeClient, s => !!s && s.phase === 'guess', 'enter guess');
}

async function castVotes(host, clients, targetFn, label) {
  const s = await stateOf(host);
  const active = s.order.filter(x => (s.departed || []).indexOf(x) < 0);
  for (const seat of active) {
    const c = clientBySeat(clients, seat);
    assert(c && c.ctx && !c.page.isClosed(), (label || 'vote') + ' 缺少座位客户端 ' + seat);
    const target = targetFn(seat, s);
    await c.page.waitForSelector('[data-act="pick-vote"][data-v="' + target + '"]', { state: 'visible', timeout: 20000 });
    // 先确认不能投自己、未选时确认按钮禁用
    const before = await c.page.evaluate(() => ({
      selfBtn: !!document.querySelector('[data-act="pick-vote"][data-v="' + FAN.getSeat() + '"]'),
      confirmDisabled: (document.getElementById('confirmVoteBtn') || {}).disabled,
    }));
    assert(!before.selfBtn, (label || 'vote') + ' 出现投给自己的按钮 seat=' + seat);
    assert(before.confirmDisabled === true, (label || 'vote') + ' 未选人时确认投票应禁用');
    await c.page.click('[data-act="pick-vote"][data-v="' + target + '"]');
    await c.page.waitForFunction(() => { const b = document.getElementById('confirmVoteBtn'); return b && !b.disabled; }, null, { timeout: 8000 });
    await c.page.click('#confirmVoteBtn');
    await sleep(80);
    try {
      await waitS(host, st => {
        if (st.phase !== 'vote') return true;
        if (st.votes && st.votes[String(seat)] === target) return true;
        const a = st.acts && st.acts[String(seat)];
        return !!(a && a.type === 'vote');
      }, (label || 'vote') + ' seat ' + seat + ' vote applied', 20000);
    } catch (err) {
      const dbg = await c.page.evaluate(() => ({
        seat: FAN.getSeat(),
        state: FAR.getState(),
        action: (document.getElementById('actionCard') || {}).innerHTML,
        toasts: Array.from(document.querySelectorAll('#toastLayer .toast')).map(x => x.textContent),
        confirmDisabled: (document.getElementById('confirmVoteBtn') || {}).disabled,
        sel: Array.from(document.querySelectorAll('.vote-btn.is-sel')).map(x => x.dataset.v),
      })).catch(e => ({ err: e.message }));
      const hostDbg = await host.page.evaluate(() => ({
        state: FAR.getState(),
      })).catch(e => ({ err: e.message }));
      throw new Error('castVotes failed seat=' + seat + ' target=' + target + ' dbg=' + JSON.stringify(dbg).slice(0, 4000) + ' host=' + JSON.stringify(hostDbg).slice(0, 2000));
    }
  }
}

async function waitResult(clients) {
  for (const c of clients) {
    if (!c.ctx || c.page.isClosed()) continue;
    await waitS(c, s => !!s && s.phase === 'result', 'phase result');
    await c.page.waitForSelector('#resultOverlay:not([hidden]) #resultCard', { timeout: 20000 });
  }
}

function parseReveal(text, re, label) {
  const m = String(text || '').match(re);
  assert(m, label + ' 文案不匹配: ' + text);
  return m;
}

/* ============================================================
   A. 着陆页 / 规则 / 320·390·480 无溢出
   ============================================================ */
async function scenarioA(browser) {
  for (const width of [320, 390, 480]) {
    const c = await boot(browser, 'A' + width, { viewport: { width, height: 844 } });
    try {
      const p = c.page;
      await assertNoOverflow(p, 'landing@' + width);
      const title = await p.textContent('.landing-title');
      assert(/冒牌艺术家闯纽约/.test(title), 'landing@' + width + ' 标题异常: ' + title);
      assert(/A FAKE ARTIST/.test(await p.textContent('.landing-en')), 'landing 缺英文名');
      assert(/3~10\s*人/.test(await p.textContent('.landing-tag')), 'landing 未展示 3~10 人');
      const steps = await p.textContent('.landing-steps');
      assert(/房主定主题/.test(steps) && /每人一笔/.test(steps) && /抓伪画家/.test(steps), 'landing 步骤异常');
      assert(/@imStar100/.test(await p.textContent('.credit')), 'landing 缺署名');

      await p.click('.landing-top [data-act="open-rules"]');
      await p.waitForSelector('#modalPanel .rules-body');
      const rules = await p.textContent('#modalPanel .rules-body');
      assert(/房主/.test(rules) && /直接决定/.test(rules), '规则未说明房主直接定主题');
      assert(/伪画家/.test(rules), '规则未说明伪画家');
      assert(/2 圈/.test(rules), '规则未说明 2 圈');
      assert(/清空/.test(rules) && /提交本笔/.test(rules) && /跳过本回合/.test(rules), '规则缺少回合操作说明');
      assert(/输入一个词/.test(rules) && /最后一次观察/.test(rules), '规则未说明输入一个词猜题');
      assert(/没有语音与聊天/.test(rules), '规则未说明无语音聊天');
      assert(/3~10 人/.test(rules), '规则未说明 3~10 人');
      await assertNoOverflow(p, 'rules@' + width);
      if (width === 390) await shot(p, 'landing-rules-390');
      await p.click('#modalPanel [data-act="modal-close"]');
      await p.waitForSelector('#modalLayer', { state: 'hidden' });

      // 等候室在三种宽度也无横向溢出；同时校验房间卡与主题面板
      await p.click('[data-act="open-create"]');
      await p.waitForSelector('#createName');
      await p.fill('#createName', '宽屏' + width);
      await p.click('#sheetPanel [data-act="create-submit"]');
      await p.waitForSelector('.screen.waiting .room-code', { timeout: 30000 });
      await assertNoOverflow(p, 'waiting@' + width);
      const waitTextAll = await p.textContent('.screen.waiting');
      assert(/3~10/.test(waitTextAll), 'waiting 未显示 3~10 人: ' + width);
      assert((await p.locator('#themeGrid .theme-btn').count()) === 6, '房主应看到 6 个主题按钮');
      assert((await p.locator('#seatGrid .seat').count()) === 10, '座位网格应为 10 格');
      if (width === 320) await shot(p, 'waiting-320');
      // 离开清理（房主离开即解散）
      await p.click('.wait-footer [data-act="leave-room"]');
      await p.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
      await p.click('#sheetPanel [data-act="confirm-ok"]');
      await p.waitForSelector('.screen.landing', { timeout: 15000 });
    } finally {
      await c.ctx.close();
    }
  }
  console.log('[A] landing / rules / overflow(320/390/480) OK');
}

/* ============================================================
   B. 3 人主流程（5 局）
   ============================================================ */
async function scenarioB(browser) {
  const sfx = rand();
  const A = await boot(browser, 'B-host');
  let B = null, C = null;
  try {
    const code = await createRoom(A, '房主A' + sfx);
    // 等候室局部 DOM：座位网格容器保持同一节点
    await A.page.evaluate(() => {
      window.__sg = document.getElementById('seatGrid');
      window.__tg = document.getElementById('themeGrid');
      window.__rc = document.querySelector('.room-card');
    });
    await waitText(A.page, '#inviteUrl', new RegExp('\\?room=' + code), 'invite url');

    B = await boot(browser, 'B-1');
    await joinRoom(B, code, '画家B' + sfx);

    // 成员视角：只读主题、无开始按钮、座位 1/10 -> 2/10
    assert((await B.page.locator('#themeGrid .theme-btn').count()) === 0, '成员不应看到可点主题按钮');
    assert((await B.page.locator('#themeGrid .theme-chip').count()) === 6, '成员应看到 6 个只读主题');
    assert((await B.page.locator('#startBtn').count()) === 0, '成员不应看到开始按钮');
    await waitText(B.page, '#themeSummary', /本局主题：动物/, 'default theme');
    await waitText(A.page, '#seatCountLabel', /^2 \/ 10 人/, 'seat count 2');
    const disabled2 = await A.page.evaluate(() => document.getElementById('startBtn').disabled);
    assert(disabled2 === true, '2 人时开始按钮应禁用');
    const hint2 = await A.page.textContent('#hostHintText');
    assert(/还差 1 位/.test(hint2), '2 人时房主提示异常: ' + hint2);

    // 房主切主题 → 成员只读同步；座位网格/主题网格未被整页重建
    await hostPickTheme(A, [B], 'food', '食物');
    const sameWaitDom = await A.page.evaluate(() => ({
      sg: window.__sg === document.getElementById('seatGrid'),
      tg: window.__tg === document.getElementById('themeGrid'),
      rc: window.__rc === document.querySelector('.room-card'),
    }));
    assert(sameWaitDom.sg && sameWaitDom.tg && sameWaitDom.rc, '等候室局部更新重建了稳定节点: ' + JSON.stringify(sameWaitDom));
    await assertNoOverflow(A.page, 'waiting-host-390');
    await assertNoOverflow(B.page, 'waiting-member-390');

    // C 通过邀请链接加入
    const invite = (await A.page.textContent('#inviteUrl')).trim();
    C = await boot(browser, 'B-2');
    await joinViaInvite(C, invite, code, '画家C' + sfx);
    await waitText(A.page, '#seatCountLabel', /^3 \/ 10 人/, 'seat count 3');
    await waitFor(
      () => B.page.evaluate(() => document.querySelectorAll('#seatGrid .seat:not(.empty)').length),
      n => n === 3,
      'member sees 3 seats'
    );
    const sameWaitDom2 = await A.page.evaluate(() => ({
      sg: window.__sg === document.getElementById('seatGrid'),
      tg: window.__tg === document.getElementById('themeGrid'),
      rc: window.__rc === document.querySelector('.room-card'),
    }));
    assert(sameWaitDom2.sg && sameWaitDom2.tg && sameWaitDom2.rc, '成员加入后等候室稳定节点被重建: ' + JSON.stringify(sameWaitDom2));
    const canStart3 = await A.page.evaluate(() => !document.getElementById('startBtn').disabled);
    assert(canStart3 === true, '3 人时开始按钮应可用');
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-waiting-host-3p.png'), fullPage: true });

    const clients = [A, B, C];

    // ---------- 第 1 局：完整绘画 + 抓伪画家 + 猜错 ----------
    let s = await startGame(A, clients, 'G1');
    assert(s.gameNo === 1, 'G1 gameNo 应为 1，实际 ' + s.gameNo);
    assert(s.category === 'food', 'G1 应按所选主题 food 抽题，实际 ' + s.category);
    const inFood = await A.page.evaluate(() => {
      const st = FAR.getState();
      const cat = FA_WORDS.categories.find(c => c.id === 'food');
      return cat.words.indexOf(st.word) >= 0;
    });
    assert(inFood, 'G1 题目不在 food 词库: ' + s.word);
    assert(s.order.length === 3 && s.order.indexOf(0) >= 0, 'G1 order 异常: ' + JSON.stringify(s.order));
    assert(typeof s.fakeSeat === 'number' && s.order.indexOf(s.fakeSeat) >= 0, 'G1 fakeSeat 异常: ' + s.fakeSeat);
    const fake1 = s.fakeSeat;
    const artists1 = clients.filter(c => c.seat !== fake1);
    const fakeClient1 = clientBySeat(clients, fake1);
    const startIdx1 = s.order.indexOf(s.startSeat);
    const roundSeats = [0, 1, 2].map(i => s.order[(startIdx1 + i) % s.order.length]);
    const first = clientBySeat(clients, roundSeats[0]);
    const second = clientBySeat(clients, roundSeats[1]);
    const third = clientBySeat(clients, roundSeats[2]);
    assert(first && second && third, 'G1 先手客户端映射异常');
    const firstName1 = await A.page.evaluate(seat => FAGame.nameOf(FAR.getState(), seat), roundSeats[0]);
    const cur0 = await curSeatOf(A);
    assert(cur0 === s.startSeat, 'G1 首回合应为随机先手座位 ' + s.startSeat + '，实际 ' + cur0);
    assert(A.page.url().includes('fake-artist'), 'A url 异常');

    // 题牌：伪画家只看 ?；真画家可秘密查看/隐藏
    assert((await fakeClient1.page.textContent('#secretMain')).trim() === '?', '伪画家题牌应显示 ?');
    assert(/你是伪画家/.test(await fakeClient1.page.textContent('#secretHint')), '伪画家题牌提示异常');
    assert(/看不到本轮绘画主题/.test(await fakeClient1.page.textContent('#secretNote')), '伪画家题牌应提示看不到本轮绘画主题');
    await fakeClient1.page.click('#secretCard', { force: true });
    await sleep(150);
    assert((await fakeClient1.page.textContent('#secretMain')).trim() === '?', '伪画家点题牌不应显示题目');
    const artistProbe = artists1[0];
    assert((await artistProbe.page.textContent('#secretMain')).trim() === '?', '真画家题牌初始应隐藏');
    await artistProbe.page.click('#secretCard');
    await waitFor(() => artistProbe.page.textContent('#secretMain'), t => String(t || '').trim() === s.word, 'artist reveal word');
    assert(/再点隐藏/.test(await artistProbe.page.textContent('#secretHint')), '真画家查看后提示应为再点隐藏');
    await artistProbe.page.click('#secretCard');
    await waitFor(() => artistProbe.page.textContent('#secretMain'), t => String(t || '').trim() === '?', 'artist hide word');

    // 当前玩家 UI：只有当前玩家有提交/跳过，其他人在观看
    const observer = clients.find(c => c !== first);
    assert((await first.page.locator('#submitStrokeBtn').count()) === 1, '当前玩家应有提交本笔');
    assert((await observer.page.locator('#submitStrokeBtn').count()) === 0, '非当前玩家不应有提交本笔');
    const observerAction = await observer.page.textContent('#actionCard');
    assert(/正在观看/.test(observerAction) && observerAction.includes(firstName1), '非当前玩家应看到观看提示: ' + observerAction);
    assert((await A.page.locator('#abortBtn').isVisible()) === true, '房主应看到结束本局');
    assert((await B.page.locator('#abortBtn').isVisible()) === false, '成员不应看到结束本局');

    // 草稿别人不可见；画一笔后清空重画
    await drawStroke(first.page);
    await sleep(350);
    assert((await first.page.evaluate(() => !document.getElementById('submitStrokeBtn').disabled)) === true, '画后提交应可用');
    assert((await first.page.evaluate(() => !document.getElementById('clearDraftBtn').disabled)) === true, '画后清空应可用');
    assert((await first.page.evaluate(() => getComputedStyle(document.getElementById('draftCanvas')).touchAction)) === 'pan-y', '画完后画布应允许页面滑动');
    assert((await observer.page.evaluate(() => getComputedStyle(document.getElementById('draftCanvas')).touchAction)) === 'pan-y', '非当前玩家画布应允许页面滑动');
    const otherBefore = await stateOf(second);
    assert(otherBefore.strokes.length === 0, '草稿不应同步给其他玩家: ' + JSON.stringify(otherBefore.strokes));
    await first.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-draft-first.png'), fullPage: true });
    await observer.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-watching-member.png'), fullPage: true });

    // 刷新恢复（草稿丢失，座位与回合保留）
    await first.page.reload({ waitUntil: 'domcontentloaded' });
    await first.page.waitForSelector('.screen.game', { timeout: 30000 });
    await first.page.waitForFunction(() => document.body.classList.contains('is-ready'));
    s = await waitS(first, st => !!st && st.phase === 'draw' && st.turn === 0, 'G1 reload restore');
    assert((await first.page.evaluate(() => FAN.getSeat())) === first.seat, '刷新后座位未恢复');
    assert((await first.page.evaluate(() => document.getElementById('submitStrokeBtn').disabled)) === true, '刷新后草稿应丢失（提交应禁用）');
    assert((await first.page.evaluate(() => document.getElementById('clearDraftBtn').disabled)) === true, '刷新后草稿应丢失（清空应禁用）');
    assert((await first.page.evaluate(() => getComputedStyle(document.getElementById('draftCanvas')).touchAction)) === 'none', '轮到我且无草稿时画布应禁止滚动以起笔');
    assert((await second.page.evaluate(() => FAR.getState().strokes.length)) === 0, '刷新后仍不应有已提交笔画');
    // 刷新后记录稳定节点（用于后续局部刷新校验）
    await A.page.evaluate(() => {
      window.__base = document.getElementById('baseCanvas');
      window.__draft = document.getElementById('draftCanvas');
      window.__strip = document.getElementById('playersStrip');
      window.__action = document.getElementById('actionCard');
    });
    await B.page.evaluate(() => {
      window.__base = document.getElementById('baseCanvas');
      window.__draft = document.getElementById('draftCanvas');
    });

    // 清空 → 重画 → 提交
    await drawStroke(first.page);
    await first.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await first.page.click('#clearDraftBtn');
    await first.page.waitForFunction(() => document.getElementById('submitStrokeBtn').disabled);
    await drawStroke(first.page);
    await first.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await first.page.click('#submitStrokeBtn');
    for (const c of clients) {
      await waitS(c, st => st.turn === 1 && st.strokes.length === 1 && (!st.acts || !Object.keys(st.acts).length), 'G1 turn1 synced');
    }
    const bDomSame = await B.page.evaluate(() => ({
      base: window.__base === document.getElementById('baseCanvas'),
      draft: window.__draft === document.getElementById('draftCanvas'),
    }));
    assert(bDomSame.base && bDomSame.draft, '对局画布节点被重建: ' + JSON.stringify(bDomSame));

    // 第 2 笔：第二棒跳过；同时验证非当前玩家不能作画
    const cur1 = await curSeatOf(A);
    assert(cur1 === roundSeats[1], 'G1 第 2 笔应为座位 ' + roundSeats[1] + '，实际 ' + cur1);
    await drawStroke(first.page);
    await sleep(300);
    assert((await first.page.evaluate(() => {
      const b = document.getElementById('submitStrokeBtn');
      return b ? b.disabled : true;
    })) === true, '非当前玩家不应能提交笔画');
    assert((await stateOf(A)).strokes.length === 1, '非当前玩家拖动画布不应改变画作');
    await second.page.waitForSelector('#skipTurnBtn', { state: 'visible' });
    await second.page.click('#skipTurnBtn');
    for (const c of clients) await waitS(c, st => st.turn === 2, 'G1 turn2 after skip');

    // 第 3 笔：第三棒画 + 提交
    await third.page.waitForSelector('#submitStrokeBtn', { state: 'visible' });
    await drawStroke(third.page);
    await third.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await third.page.click('#submitStrokeBtn');
    for (const c of clients) await waitS(c, st => st.turn === 3 && st.strokes.length === 2, 'G1 turn3 round2');

    // 第 4、5 笔：第一 / 第二棒画 + 提交；第 6 笔：第三棒跳过
    await first.page.waitForSelector('#submitStrokeBtn', { state: 'visible' });
    await drawStroke(first.page);
    await first.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await first.page.click('#submitStrokeBtn');
    for (const c of clients) await waitS(c, st => st.turn === 4 && st.strokes.length === 3, 'G1 turn4');
    await second.page.waitForSelector('#submitStrokeBtn', { state: 'visible' });
    await drawStroke(second.page);
    await second.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await second.page.click('#submitStrokeBtn');
    for (const c of clients) await waitS(c, st => st.turn === 5 && st.strokes.length === 4, 'G1 turn5');
    await third.page.waitForSelector('#skipTurnBtn', { state: 'visible' });
    await third.page.click('#skipTurnBtn');
    for (const c of clients) await waitS(c, st => st.phase === 'discuss', 'G1 discuss');
    const sd = await stateOf(A);
    assert(sd.strokes.length === 4, 'G1 应共 4 笔，实际 ' + sd.strokes.length);

    // 讨论：仅房主可见开始投票
    await waitText(A.page, '#bannerTitle', /谁在假装知道/, 'discuss banner');
    assert((await A.page.locator('[data-act="start-vote"]').count()) === 1, '房主讨论阶段应有开始投票');
    assert((await B.page.locator('[data-act="start-vote"]').count()) === 0, '成员不应看到开始投票');
    assert((await B.page.textContent('#actionCard')).includes('等待房主开始投票'), '成员应等待房主开始投票');
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-discuss-host.png'), fullPage: true });
    await hostStartVote(A, clients);

    // 投票：所有真画家投伪画家，伪画家投 (fakeSeat+1)%3 → 伪画家唯一最高票
    const voteMap1 = seat => (seat === fake1 ? (fake1 + 1) % 3 : fake1);
    await castVotes(A, clients, voteMap1, 'G1');
    for (const c of clients) await waitS(c, st => st.phase === 'observe', 'G1 observe');
    await waitText(fakeClient1.page, '#bannerTitle', /你被抓到了 · 还有翻盘机会：猜中题目/, 'fake observe banner');
    for (const ac of artists1) {
      await waitText(ac.page, '#bannerTitle', /抓到了！· 伪画家还能猜题翻盘/, 'artist observe banner');
    }
    assert((await fakeClient1.page.textContent('#secretMain')).trim() === '?', '伪画家观察阶段题牌仍应为 ?');
    assert(/你是伪画家/.test(await fakeClient1.page.textContent('#secretHint')), '伪画家观察阶段题牌提示异常');
    assert(/看不到本轮绘画主题/.test(await fakeClient1.page.textContent('#secretNote')), '伪画家观察阶段应提示看不到本轮绘画主题');
    assert((await fakeClient1.page.locator('[data-act="begin-guess"]').count()) === 1, '伪画家观察阶段应有开始猜题');
    assert((await artists1[0].page.locator('[data-act="begin-guess"]').count()) === 0, '真画家观察阶段不应有开始猜题');
    assert((await artists1[0].page.textContent('#actionCard')).includes('等待伪画家开始猜题'), '真画家应等待猜题');
    await fakeClient1.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-observe-fake.png'), fullPage: true });
    await artists1[0].page.screenshot({ path: path.join(SHOTS, 'e2e-g1-observe-artist.png'), fullPage: true });

    // 开始猜题 → 自由输入 → 故意猜错
    await clickBeginGuess(fakeClient1);
    for (const c of clients) await waitS(c, st => st.phase === 'guess', 'G1 guess');
    const sg = await stateOf(A);
    assert(!('options' in sg), '猜题阶段不应再生成候选词: ' + JSON.stringify(sg.options));
    assert((await fakeClient1.page.locator('.guess-btn').count()) === 0, '不应再显示候选词按钮');
    assert((await fakeClient1.page.locator('#guessInput').count()) === 1, '伪画家应看到猜题输入框');
    assert((await fakeClient1.page.locator('#submitGuessBtn').count()) === 1, '伪画家应看到猜题提交按钮');
    assert((await artists1[0].page.locator('#guessInput').count()) === 0, '真画家不应看到猜题输入框');
    assert((await artists1[0].page.locator('#submitGuessBtn').count()) === 0, '真画家不应看到猜题提交按钮');
    await waitText(fakeClient1.page, '.guess-question', /这幅画的题目是什么/, 'guess question');
    await waitText(fakeClient1.page, '.guess-hint', /输入一个词/, 'guess hint');
    await waitText(fakeClient1.page, '#submitGuessBtn', /提交/, 'guess submit');
    assert(await fakeClient1.page.locator('#submitGuessBtn').isDisabled(), '空输入时提交按钮应禁用');
    await waitText(artists1[0].page, '#actionCard', /等待伪画家猜题/, 'artist wait guess');
    await fakeClient1.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-guess.png'), fullPage: true });
    const wrongWord = '完全猜错的词';
    await sleep(260);
    await fakeClient1.page.fill('#guessInput', '   ');
    assert(await fakeClient1.page.locator('#submitGuessBtn').isDisabled(), '仅空白时提交按钮应禁用');
    await fakeClient1.page.fill('#guessInput', wrongWord);
    assert(!(await fakeClient1.page.locator('#submitGuessBtn').isDisabled()), '输入答案后提交按钮应可用');
    await fakeClient1.page.click('#submitGuessBtn');
    await waitResult(clients);
    const sr1 = await stateOf(A);
    assert(sr1.winner === 'artists' && sr1.endReason === 'caught-wrong', 'G1 应真画家胜(caught-wrong): ' + sr1.winner + '/' + sr1.endReason);
    assert(sr1.guess === wrongWord && sr1.guessCorrect === false, 'G1 guess 记录异常');
    for (const c of clients) {
      await waitText(c.page, '#resultCard .result-title', /真画家胜利/, 'G1 result title');
      await waitText(c.page, '#resultCard .result-badge', /REAL ARTISTS WIN/, 'G1 result badge');
      await waitText(c.page, '#resultCard .result-subtitle', /真画家，识破了伪装！/, 'G1 result subtitle');
      const card = await c.page.textContent('#resultCard');
      assert(card.includes('被识破，还猜错了题目（猜的是「' + wrongWord + '」）。'), 'G1 verdict 异常: ' + card.slice(0, 300));
      assert(card.includes(sr1.word), '结算应公开题目');
      assert(card.includes('主题：食物'), '结算应公开主题');
      assert(card.includes('投票统计'), '结算应有投票统计');
      assert(card.includes('唯一最高票：') && card.includes('（伪画家被识破）'), '结算应标明伪画家被识破');
    }
    const fakeName1 = await A.page.evaluate(() => FAGame.nameOf(FAR.getState(), FAR.getState().fakeSeat));
    assert((await A.page.textContent('#resultCard .result-reveal')).includes(fakeName1), '结算应公开伪画家名字');
    assert((await A.page.locator('#resultCard [data-act="rematch"]').count()) === 1, '房主结算应有再来一局');
    assert((await B.page.locator('#resultCard [data-act="rematch"]').count()) === 0, '成员结算不应有再来一局');
    assert(/等房主选好主题开始下一局/.test(await B.page.textContent('#resultCard')), '成员应看到等待房主提示');
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-result-host.png') });
    await B.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-result-member.png') });

    // 结算遮罩下画布节点稳定（可查看画作）
    const aDomSame = await A.page.evaluate(() => ({
      base: window.__base === document.getElementById('baseCanvas'),
      draft: window.__draft === document.getElementById('draftCanvas'),
      strip: window.__strip === document.getElementById('playersStrip'),
      action: window.__action === document.getElementById('actionCard'),
    }));
    assert(aDomSame.base && aDomSame.draft && aDomSame.strip && aDomSame.action, '对局稳定节点被重建: ' + JSON.stringify(aDomSame));

    // 看看画作 ↔ 返回结算
    await A.page.click('#resultCard [data-act="toggle-result"]');
    await A.page.waitForSelector('#resultOverlay', { state: 'hidden' });
    assert((await A.page.locator('#resultReturnBar').isVisible()) === true, '隐藏结算后应出现返回结算');
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g1-view-art.png') });
    await A.page.click('#resultReturnBar [data-act="toggle-result"]');
    await A.page.waitForSelector('#resultOverlay:not([hidden])');
    assert((await A.page.locator('#resultReturnBar').isVisible()) === false, '返回结算后隐藏返回条');

    // ---------- 再来一局 → 改主题 → 第 2 局：全跳过 → 投票打平 ----------
    await A.page.click('#resultCard [data-act="rematch"]');
    await waitAllWaiting(clients);
    assert((await A.page.evaluate(() => FAN.getRoomView().gameNo)) === 1, '回等候室后 gameNo 应保留为 1');
    assert((await A.page.locator('#seatGrid .seat:not(.empty)').count()) === 3, '再来一局应保留 3 个座位');
    await hostPickTheme(A, [B, C], 'place', '地点');
    s = await startGame(A, clients, 'G2');
    assert(s.gameNo === 2, 'G2 gameNo 应为 2，实际 ' + s.gameNo);
    assert(s.category === 'place', 'G2 应按新主题 place 开局，实际 ' + s.category);
    const inPlace = await A.page.evaluate(() => {
      const st = FAR.getState();
      const cat = FA_WORDS.categories.find(c => c.id === 'place');
      return cat.words.indexOf(st.word) >= 0;
    });
    assert(inPlace, 'G2 题目不在 place 词库');
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g2-game-host.png'), fullPage: true });
    await skipWholeDraw(A, clients);
    await hostStartVote(A, clients);
    await castVotes(A, clients, seat => (seat + 1) % 3, 'G2 tie');
    await waitResult(clients);
    const sr2 = await stateOf(A);
    assert(sr2.winner === 'fake' && sr2.endReason === 'tie', 'G2 应为 tie 伪画家胜: ' + sr2.winner + '/' + sr2.endReason);
    assert(sr2.strokes.length === 0, 'G2 全跳过应 0 笔');
    for (const c of clients) {
      await waitText(c.page, '#resultCard .result-title', /伪画家胜利/, 'G2 tie title');
      await waitText(c.page, '#resultCard .result-badge', /FAKE ARTIST WINS/, 'G2 tie badge');
      const card = await c.page.textContent('#resultCard');
      assert(card.includes('最高票打平，无人被投出。伪画家没有被大家识破，成功蒙混过关。'), 'G2 tie verdict 异常');
      assert(/最高票打平/.test(card), 'G2 统计应说明打平');
    }
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g2-tie-result.png') });

    // ---------- 再来一局 → 第 3 局：全跳过 → 抓伪画家 → 猜中（caught-guessed） ----------
    await A.page.click('#resultCard [data-act="rematch"]');
    await waitAllWaiting(clients);
    s = await startGame(A, clients, 'G3');
    assert(s.gameNo === 3 && s.category === 'place', 'G3 应延续主题 place 且 gameNo=3');
    const fake3 = s.fakeSeat;
    await skipWholeDraw(A, clients);
    await hostStartVote(A, clients);
    await castVotes(A, clients, seat => (seat === fake3 ? (fake3 + 1) % 3 : fake3), 'G3');
    for (const c of clients) await waitS(c, st => st.phase === 'observe', 'G3 observe');
    const fakeClient3 = clientBySeat(clients, fake3);
    await clickBeginGuess(fakeClient3);
    for (const c of clients) await waitS(c, st => st.phase === 'guess', 'G3 guess');
    const sg3 = await stateOf(A);
    assert(!('options' in sg3), 'G3 不应生成候选词');
    assert((await fakeClient3.page.locator('#guessInput').count()) === 1, 'G3 应有猜题输入框');
    await waitText(fakeClient3.page, '.guess-hint', /输入一个词/, 'G3 guess hint');
    await sleep(260);
    await fakeClient3.page.fill('#guessInput', '  ' + sg3.word + '  ');
    await fakeClient3.page.press('#guessInput', 'Enter');
    await waitResult(clients);
    const sr3 = await stateOf(A);
    assert(sr3.winner === 'fake' && sr3.endReason === 'caught-guessed' && sr3.guessCorrect === true, 'G3 应伪画家猜中翻盘: ' + sr3.winner + '/' + sr3.endReason);
    assert(sr3.guess === sg3.word, 'G3 猜题记录应去除首尾空白: ' + JSON.stringify(sr3.guess));
    for (const c of clients) {
      await waitText(c.page, '#resultCard .result-title', /伪画家胜利/, 'G3 win title');
      await waitText(c.page, '#resultCard .result-badge', /FAKE ARTIST WINS/, 'G3 win badge');
      const card = await c.page.textContent('#resultCard');
      assert(card.includes('抓到了，却猜中了题目「' + sr3.word + '」，完美翻盘！'), 'G3 verdict 异常');
      assert(/猜对了/.test(card), 'G3 猜题结果应显示猜对');
    }
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g3-guessed-result.png') });

    // ---------- 再来一局 → 第 4 局：全跳过 → 投出真画家（not-caught） ----------
    await A.page.click('#resultCard [data-act="rematch"]');
    await waitAllWaiting(clients);
    s = await startGame(A, clients, 'G4');
    assert(s.gameNo === 4, 'G4 gameNo 应为 4');
    const fake4 = s.fakeSeat;
    const target4 = s.order.find(x => x !== fake4);
    const target4Name = await A.page.evaluate(seat => FAGame.nameOf(FAR.getState(), seat), target4);
    await skipWholeDraw(A, clients);
    await hostStartVote(A, clients);
    await castVotes(A, clients, seat => {
      if (seat === target4) return fake4 === seat ? (seat + 1) % 3 : fake4;
      return target4;
    }, 'G4');
    await waitResult(clients);
    const sr4 = await stateOf(A);
    assert(sr4.winner === 'fake' && sr4.endReason === 'not-caught', 'G4 应为 not-caught 伪画家胜: ' + sr4.winner + '/' + sr4.endReason);
    for (const c of clients) {
      await waitText(c.page, '#resultCard .result-title', /伪画家胜利/, 'G4 title');
      const card = await c.page.textContent('#resultCard');
      assert(card.includes('大家投出了 ' + target4Name + '，但伪画家另有其人。伪画家没有被大家识破，成功蒙混过关。'), 'G4 verdict 异常: ' + card.slice(0, 260));
    }
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g4-not-caught-result.png') });

    // ---------- 再来一局 → 第 5 局：伪画家中途离席（fake-left）→ 房主离开 ----------
    await A.page.click('#resultCard [data-act="rematch"]');
    await waitAllWaiting(clients);
    let s5 = null;
    let fake5 = 0;
    let fakeClient5 = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      s5 = await startGame(A, clients, 'G5');
      fake5 = s5.fakeSeat;
      if (fake5 !== 0) { fakeClient5 = clientBySeat(clients, fake5); break; }
      // 伪画家恰好是房主：结束本局回等候室重开（也顺带验证一次房主结束本局）
      await A.page.click('[data-act="host-abort"]');
      await A.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
      await A.page.click('#sheetPanel [data-act="confirm-ok"]');
      await waitAllWaiting(clients);
    }
    assert(fake5 !== 0 && fakeClient5, '无法抽到非房主伪画家（重试 6 次）');
    assert(fakeClient5.seat === fake5, 'fake5 客户端座位不匹配');
    // 伪画家离席（若恰好轮到伪画家，也同时验证自动跳过/胜负判定）
    await fakeClient5.page.click('.hud [data-act="leave-room"]');
    await fakeClient5.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await fakeClient5.page.click('#sheetPanel [data-act="confirm-ok"]');
    await fakeClient5.page.waitForSelector('.screen.landing', { timeout: 20000 });
    const remaining5 = clients.filter(c => c !== fakeClient5);
    await waitResult(remaining5);
    const sr5 = await stateOf(A);
    assert(sr5.winner === 'artists' && sr5.endReason === 'fake-left', 'G5 应为 fake-left 真画家胜: ' + sr5.winner + '/' + sr5.endReason);
    assert((sr5.departed || []).indexOf(fake5) >= 0, 'G5 departed 应包含伪画家');
    for (const c of remaining5) {
      await waitText(c.page, '#resultCard .result-title', /真画家胜利/, 'G5 title');
      await waitText(c.page, '#resultCard .result-badge', /REAL ARTISTS WIN/, 'G5 badge');
      const card = await c.page.textContent('#resultCard');
      assert(card.includes('伪画家中途离席，真画家直接获胜。'), 'G5 verdict 异常');
      assert(/未进入猜题（伪画家离席）/.test(card), 'G5 猜题行应说明伪画家离席: ' + card.slice(0, 400));
    }
    await A.page.screenshot({ path: path.join(SHOTS, 'e2e-g5-fake-left-result.png') });

    // 房主离开（结算页）→ 成员状态页 → 回首页
    await A.page.click('#resultCard [data-act="leave-room"]');
    await A.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await A.page.click('#sheetPanel [data-act="confirm-ok"]');
    await A.page.waitForSelector('.screen.landing', { timeout: 20000 });
    for (const c of remaining5.filter(x => x !== A)) {
      await c.page.waitForSelector('.screen.status-page[data-screen="status:host-left"]', { timeout: 25000 });
      await waitText(c.page, '.status-title', /房主离开了房间/, 'host-left status title');
    }
    const member5 = remaining5.find(x => x !== A);
    await shot(member5, 'host-left-status');
    await member5.page.click('[data-act="go-home"]');
    await member5.page.waitForSelector('.screen.landing', { timeout: 15000 });
    console.log('[B] 3-player 5 games (caught-wrong / tie / caught-guessed / not-caught / fake-left) + host-left OK');
  } finally {
    for (const c of [A, B, C]) {
      if (c && c.ctx) { try { await c.ctx.close(); } catch (e) { /* ignore */ } }
    }
  }
}

/* ============================================================
   C. 房主「结束本局」二次确认
   ============================================================ */
async function scenarioC(browser) {
  const sfx = rand();
  const A = await boot(browser, 'C-host');
  const B = await boot(browser, 'C-1');
  const C = await boot(browser, 'C-2');
  try {
    const code = await createRoom(A, '中止A' + sfx);
    await joinRoom(B, code, '中止B' + sfx);
    await joinRoom(C, code, '中止C' + sfx);
    await waitText(A.page, '#seatCountLabel', /^3 \/ 10 人/, 'C seat count');
    const s1 = await startGame(A, [A, B, C], 'C');
    const gameNo1 = s1.gameNo;
    // 取消
    await A.page.click('[data-act="host-abort"]');
    await A.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    assert(/结束本局/.test(await A.page.textContent('#sheetPanel')), '结束本局确认弹层标题异常');
    await A.page.click('#sheetPanel [data-act="confirm-cancel"]');
    await A.page.waitForSelector('#sheetLayer', { state: 'hidden' });
    await sleep(400);
    assert((await stateOf(A)).phase === 'draw', '取消后应仍在对局中');
    // 确认
    await A.page.click('[data-act="host-abort"]');
    await A.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await A.page.click('#sheetPanel [data-act="confirm-ok"]');
    await waitAllWaiting([A, B, C]);
    await waitFor(
      () => A.page.evaluate(() => { const v = FAN.getRoomView(); return v && v.gameNo; }),
      n => n === gameNo1,
      'abort preserves gameNo'
    );
    assert((await A.page.locator('#seatGrid .seat:not(.empty)').count()) === 3, '结束本局后应保留座位');
    await waitFor(
      () => B.page.evaluate(() => document.querySelectorAll('#seatGrid .seat:not(.empty)').length),
      n => n === 3,
      'member waiting after abort'
    );
    // 中止后可直接再开局，gameNo+1
    const s2 = await startGame(A, [A, B, C], 'C again');
    assert(s2.gameNo === gameNo1 + 1, '结束本局后重开 gameNo 应 +1');
    // 清理：房主离开
    await A.page.click('.hud [data-act="leave-room"]');
    await A.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await A.page.click('#sheetPanel [data-act="confirm-ok"]');
    await A.page.waitForSelector('.screen.landing', { timeout: 20000 });
    await B.page.waitForSelector('.screen.status-page[data-screen="status:host-left"]', { timeout: 25000 });
    console.log('[C] host abort confirm (cancel / confirm -> waiting, gameNo preserved) OK');
  } finally {
    for (const c of [A, B, C]) { try { await c.ctx.close(); } catch (e) { /* ignore */ } }
  }
}

/* ============================================================
   D. 4 人离席：当前玩家离席自动跳过 / 投票中离席自动计票
   ============================================================ */
async function scenarioD(browser) {
  const sfx = rand();
  const D0 = await boot(browser, 'D-host');
  const D1 = await boot(browser, 'D-1');
  const D2 = await boot(browser, 'D-2');
  const D3 = await boot(browser, 'D-3');
  const all = [D0, D1, D2, D3];
  try {
    const code = await createRoom(D0, '离席A' + sfx);
    await joinRoom(D1, code, '离席B' + sfx);
    await joinRoom(D2, code, '离席C' + sfx);
    await joinRoom(D3, code, '离席D' + sfx);
    await waitText(D0.page, '#seatCountLabel', /^4 \/ 10 人/, 'D seat count');
    let s = await startGame(D0, all, 'D');
    const turnSeat = t => D0.page.evaluate(n => FAGame.seatAtTurn(FAR.getState(), n), t);
    let p1 = await turnSeat(1);
    for (let attempt = 0; attempt < 12 && (p1 === 0 || p1 === s.fakeSeat); attempt++) {
      // 第二棒离席以验证自动跳过：该座位不能是房主（否则房间解散），也不能是伪画家（否则直接 fake-left）
      await D0.page.click('[data-act="host-abort"]');
      await D0.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
      await D0.page.click('#sheetPanel [data-act="confirm-ok"]');
      await waitAllWaiting(all);
      s = await startGame(D0, all, 'D');
      p1 = await turnSeat(1);
    }
    assert(p1 !== 0 && p1 !== s.fakeSeat, 'D 无法抽到可离席的非房主非伪画家第二棒（重试 12 次）');
    assert(s.order.length === 4, 'D order 应为 4 人');
    const p0 = s.startSeat;
    const p2 = await turnSeat(2);
    const p3 = await turnSeat(3);
    assert((await curSeatOf(D0)) === p0, 'D 首回合应为随机先手座位 ' + p0);
    const c0 = clientBySeat(all, p0);
    const c1 = clientBySeat(all, p1);
    const c2 = clientBySeat(all, p2);
    const c3 = clientBySeat(all, p3);
    assert(c0 && c1 && c2 && c3, 'D 先手客户端映射异常');

    // 第 1 笔：先手画 + 提交
    await drawStroke(c0.page);
    await c0.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await c0.page.click('#submitStrokeBtn');
    for (const c of all) await waitS(c, st => st.turn === 1 && st.strokes.length === 1, 'D turn1');
    assert((await curSeatOf(D0)) === p1, 'D 当前应轮到第二棒座位 ' + p1);

    // 第二棒是当前玩家，离席 → 自动跳过到第三棒
    await c1.page.click('.hud [data-act="leave-room"]');
    await c1.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await c1.page.click('#sheetPanel [data-act="confirm-ok"]');
    await c1.page.waitForSelector('.screen.landing', { timeout: 20000 });
    await waitS(D0, st => (st.departed || []).indexOf(p1) >= 0 && st.turn === 2, 'D auto skip departed current');
    assert((await curSeatOf(D0)) === p2, '离席后应自动跳到第三棒座位 ' + p2);
    await waitS(c2, st => !!st && st.phase === 'draw', 'D c2 stays');
    await c2.page.waitForSelector('#submitStrokeBtn', { state: 'visible', timeout: 20000 });
    const chipOut = await D0.page.textContent('#playersStrip');
    assert(/已离席/.test(chipOut), '座位条应显示已离席');

    // 继续画完剩余回合：第三棒画；第四棒跳过；第一棒画；第二棒已离席自动跳过；第三棒画；第四棒跳过
    await drawStroke(c2.page);
    await c2.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await c2.page.click('#submitStrokeBtn');
    await waitS(D0, st => st.turn === 3 && st.strokes.length === 2, 'D turn3');
    await c3.page.waitForSelector('#skipTurnBtn', { state: 'visible' });
    await c3.page.click('#skipTurnBtn');
    await waitS(D0, st => st.turn === 4, 'D turn4 round2');
    await c0.page.waitForSelector('#submitStrokeBtn', { state: 'visible' });
    await drawStroke(c0.page);
    await c0.page.waitForFunction(() => !document.getElementById('submitStrokeBtn').disabled);
    await c0.page.click('#submitStrokeBtn');
    await waitS(D0, st => st.turn === 6 && st.strokes.length === 3, 'D turn6 (auto skip departed)');
    assert((await stateOf(D0)).phase === 'draw', 'D 跳过离席后应仍在作画阶段');
    assert((await curSeatOf(D0)) === p2, 'D 第 2 圈离席者之后应轮到第三棒座位 ' + p2);
    try {
      await c2.page.waitForSelector('#submitStrokeBtn', { state: 'visible', timeout: 20000 });
    } catch (err) {
      const dbg = {
        host: await stateOf(D0),
        c2: await stateOf(c2),
        c2dom: await c2.page.evaluate(() => ({
          seat: FAN.getSeat(),
          action: (document.getElementById('actionCard') || {}).textContent,
          btns: Array.from(document.querySelectorAll('#actionCard button')).map(b => b.id + ':' + b.textContent),
          screen: document.getElementById('app').dataset.screen,
          overlay: document.getElementById('resultOverlay') && !document.getElementById('resultOverlay').hidden,
        })),
      };
      throw new Error('D c2 turn6 wait failed: ' + JSON.stringify(dbg).slice(0, 3000));
    }
    await drawStroke(c2.page);
    await c2.page.waitForFunction(() => { const b = document.getElementById('submitStrokeBtn'); return b && !b.disabled; });
    await c2.page.click('#submitStrokeBtn');
    await waitS(D0, st => st.turn === 7 && st.strokes.length === 4, 'D turn7');
    await c3.page.waitForSelector('#skipTurnBtn', { state: 'visible' });
    await c3.page.click('#skipTurnBtn');
    for (const c of [D0, c0, c2, c3]) await waitS(c, st => st.phase === 'discuss', 'D discuss');
    assert((await stateOf(D0)).strokes.length === 4, 'D 应共 4 笔');

    // 讨论 → 投票；选择一名非房主非伪画家的在座成员离席 → 剩余 2 人自动计票打平
    const activeAtVote = all.filter(c => c !== c1);
    await hostStartVote(D0, activeAtVote);
    await waitS(D0, st => st.phase === 'vote', 'D vote');
    const activeSeats = await D0.page.evaluate(() => FAGame.activeSeats(FAR.getState()));
    const nonHostActive = activeSeats.filter(x => x !== 0);
    const voteLeaveSeat = nonHostActive.find(x => x !== s.fakeSeat) || nonHostActive[0];
    const otherSeat = nonHostActive.find(x => x !== voteLeaveSeat);
    const cVoteLeave = clientBySeat(all, voteLeaveSeat);
    const cOther = clientBySeat(all, otherSeat);
    assert(cVoteLeave && cOther && voteLeaveSeat !== 0 && otherSeat !== 0, 'D 投票离席座位选择异常');
    await D0.page.waitForSelector('[data-act="pick-vote"][data-v="' + otherSeat + '"]', { state: 'visible' });
    await D0.page.click('[data-act="pick-vote"][data-v="' + otherSeat + '"]');
    await D0.page.click('#confirmVoteBtn');
    await waitS(D0, st => st.votes && st.votes['0'] === otherSeat && st.phase === 'vote', 'D host vote applied');
    await cVoteLeave.page.click('.hud [data-act="leave-room"]');
    await cVoteLeave.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await cVoteLeave.page.click('#sheetPanel [data-act="confirm-ok"]');
    await cVoteLeave.page.waitForSelector('.screen.landing', { timeout: 20000 });
    await waitS(D0, st => (st.departed || []).indexOf(voteLeaveSeat) >= 0 && st.phase === 'vote', 'D vote member departed');
    assert((await stateOf(D0)).phase === 'vote', 'D 投票成员离席后仍应等待另一名在座成员投票');
    await cOther.page.waitForSelector('[data-act="pick-vote"][data-v="0"]', { state: 'visible' });
    await cOther.page.click('[data-act="pick-vote"][data-v="0"]');
    await cOther.page.click('#confirmVoteBtn');
    await waitResult([D0, cOther]);
    const sr = await stateOf(D0);
    assert(sr.endReason === 'tie' && sr.winner === 'fake', 'D 自动计票应打平: ' + sr.endReason + '/' + sr.winner);
    const tally = await D0.page.textContent('#resultCard');
    assert((await D0.page.locator('#resultCard .tally-row').count()) === 2, '投票统计应只统计在座的 2 人');
    assert(/最高票打平/.test(tally), 'D 统计应说明打平');
    await D0.page.screenshot({ path: path.join(SHOTS, 'e2e-d-depart-result.png') });

    // 房主离开 → 剩余成员状态页
    await D0.page.click('#resultCard [data-act="leave-room"]');
    await D0.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await D0.page.click('#sheetPanel [data-act="confirm-ok"]');
    await D0.page.waitForSelector('.screen.landing', { timeout: 20000 });
    await cOther.page.waitForSelector('.screen.status-page[data-screen="status:host-left"]', { timeout: 25000 });
    await cOther.page.click('[data-act="go-home"]');
    await cOther.page.waitForSelector('.screen.landing', { timeout: 15000 });
    console.log('[D] departures: auto-skip current / auto-tally in vote / host-left OK');
  } finally {
    for (const c of all) { try { await c.ctx.close(); } catch (e) { /* ignore */ } }
  }
}

(async () => {
  const browser = await chromium.launch();
  const only = process.argv[2] || '';
  try {
    if (!only || only === 'A') await scenarioA(browser);
    if (!only || only === 'B') await scenarioB(browser);
    if (!only || only === 'C') await scenarioC(browser);
    if (!only || only === 'D') await scenarioD(browser);
    if (problems.length) {
      console.error('页面/网络异常 ' + problems.length + ' 条:');
      console.error(JSON.stringify(problems.slice(0, 40), null, 2));
      process.exitCode = 1;
    } else {
      console.log('ALL E2E PASS, problems=0');
    }
  } catch (e) {
    console.error('E2E FAIL:', e && e.stack ? e.stack : e);
    if (problems.length) console.error('PROBLEMS:', JSON.stringify(problems.slice(0, 30), null, 2));
    if (process.env.E2E_LOGS) {
      for (const c of ALL_CLIENTS) {
        if (!c.logs || !c.logs.length) continue;
        console.error('--- LOGS ' + c.tag + ' (last 60) ---');
        for (const line of c.logs.slice(-60)) console.error(line);
      }
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
