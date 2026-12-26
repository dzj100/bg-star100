/**
 * 驴桥 · 端到端联机测试（Playwright / Chromium / 390x844 移动视口）
 *
 * 依赖：项目根 node_modules 里的 playwright
 * 运行：node lvqiao/test-e2e.js
 * 前置：node take-time/serve.js 在 8123 端口服务项目根
 *
 * 覆盖：
 *  A 着陆页 / 规则弹层 + 320·390·480 无横向溢出（新版 / 手动输入）
 *  B 3 人全流程：建房 → 2 人时不可开局 → 改时限同步 → 3 人开局 →
 *    叙事阶段完整出牌编故事 → 回忆阶段手动输入（无效词拦截 + 猜中 + 跳过）→
 *    刷新恢复保留座位与对局 → 终局排名 → 再来一局 →
 *    成员离席标记离场 → 房主离开解散房间 / 成员收到房主离开状态页
 *  C 等候室局部更新 + 叙事模式切换与线下语音分支：成员加入/退出不整页替换 →
 *    房主切换线上文字/线下语音并同步成员 →
 *    线下语音开局无故事输入框、选牌即打 → 故事文本为空 → 回忆阶段仍需手动输入猜词
 *
 * 使用真实 Supabase 共享房间表：昵称带随机后缀，结束后房主离开关闭房间。
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:8123/lvqiao/index.html';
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
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => problems.push({ tag, kind: 'pageerror', text: e.message }));
  page.on('console', m => {
    if (m.type() === 'error') problems.push({ tag, kind: 'console', text: m.text().slice(0, 300) });
  });
  page.on('response', res => {
    if (res.status() >= 400) {
      problems.push({ tag, kind: 'http', text: res.status() + ' ' + res.url().slice(0, 200) });
    }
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
    await sleep(120);
  }
  throw new Error('waitFor timeout: ' + label + ' (last=' + JSON.stringify(last).slice(0, 2400) + ')');
}

function stateOf(c) {
  return c.page.evaluate(() => (window.LQR && LQR.getState && LQR.getState()) || null);
}

function waitS(c, pred, label, timeout) {
  return waitFor(() => stateOf(c), s => !!s && pred(s), (c.tag || '') + ' ' + label, timeout);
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

function assertRulesText(text, label) {
  assert(/新版/.test(text), label + ' 规则未包含「新版」');
  assert(/手动输入/.test(text), label + ' 规则未包含「手动输入」');
  assert(/猜错/.test(text), label + ' 规则未包含「猜错」');
}

async function scenarioA(browser) {
  for (const width of [320, 390, 480]) {
    const c = await boot(browser, 'A' + width, { viewport: { width, height: 844 } });
    try {
      const p = c.page;
      await assertNoOverflow(p, 'landing@' + width);
      const title = await p.textContent('.landing-title');
      assert(/驴桥/.test(title), 'landing@' + width + ' 标题异常: ' + title);
      assert(/3~6\s*人/.test(await p.textContent('.landing-tag')), 'landing@' + width + ' 未展示 3~6 人');
      await p.click('[data-act="open-rules"]');
      await p.waitForSelector('#modalPanel .rules-body');
      const rules = await p.textContent('#modalPanel .rules-body');
      assertRulesText(rules, 'rules@' + width);
      assert(/3~6 人/.test(rules), 'rules@' + width + ' 未说明 3~6 人');
      await assertNoOverflow(p, 'rules@' + width);
      if (width === 390) await shot(p, 'landing-rules-390');
      await p.click('#modalPanel [data-act="sheet-close"]');
      await p.waitForSelector('#modalLayer', { state: 'hidden' });
      assert(!(await p.isVisible('#modalLayer')), 'rules@' + width + ' 弹层未关闭');
    } finally {
      await c.ctx.close();
    }
  }
  console.log('[A] landing / rules / overflow OK');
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

function pendingKey(s) {
  const p = s && s.pending;
  return [
    s && s.gameNo,
    s && s.phase,
    s && s.phaseName,
    s && s.round,
    p ? [p.nonce == null ? '' : p.nonce, p.kind || '', p.seat == null ? '' : p.seat].join('_') : 'none',
  ].join('|');
}

async function actPlayCard(actor) {
  const p = actor.page;
  const card = p.locator('.screen.playing [data-act="pick-card"]:not([disabled])').first();
  await card.waitFor({ state: 'visible', timeout: 20000 });
  const cardText = (await card.getAttribute('data-v')) || '';
  assert(cardText, '没有可用手牌');
  await card.click();
  await p.waitForSelector('#storyInput');
  const story = '第' + (await p.evaluate(() => {
    const s = LQR.getState();
    return s ? (s.round || 1) + '轮-' + String(s.seq || 0) : '1轮';
  })) + '句，小驴走过木桥';
  await p.fill('#storyInput', story);
  await p.click('.screen.playing [data-act="submit-card"]');
}

async function actPlayVoice(actor) {
  const p = actor.page;
  await p.waitForSelector('.screen.playing [data-act="pick-card"]:not([disabled])', { state: 'visible', timeout: 25000 });
  assert(!(await p.isVisible('#storyInput')), '线下语音模式不应出现故事输入框 #storyInput');
  const card = p.locator('.screen.playing [data-act="pick-card"]:not([disabled])').first();
  await card.click();
  await p.click('.screen.playing [data-act="submit-card"]');
}

async function actGuess(actor, word) {
  const p = actor.page;
  await p.waitForSelector('#guessInput');
  await p.fill('#guessInput', word);
  await p.click('.screen.playing [data-act="submit-guess"]');
}

async function actPass(actor) {
  const p = actor.page;
  await p.waitForSelector('.screen.playing [data-act="pass-guess"]');
  await p.click('.screen.playing [data-act="pass-guess"]');
  await p.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
  await p.click('#sheetPanel [data-act="confirm-ok"]');
}

async function scenarioB(browser) {
  const suffix = rand();
  const clients = {};
  const bySeat = {};
  let host, g1, g2;
  try {
    host = await boot(browser, 'host');
    g1 = await boot(browser, 'guest1');
    g2 = await boot(browser, 'guest2');
    clients.host = host; clients.g1 = g1; clients.g2 = g2;

    const code = await createRoom(host, '桥主' + suffix);
    await host.page.waitForSelector('.screen.waiting');
    bySeat[0] = host;
    host.seat = await host.page.evaluate(() => LQN.getSeat());
    assert(host.seat === 0, '房主座位应为 0，实际 ' + host.seat);
    const view0 = await host.page.evaluate(() => LQN.getRoomView());
    assert(view0 && view0.isHost && view0.code === code, '房主等待室视图异常');
    assert(view0.canStart === false, '1 人时不应允许开局');
    assert(/还差\s*2\s*位/.test(await host.page.textContent('#hostHintText')), '1 人时提示未显示还差 2 位');
    const waitText = await host.page.textContent('.screen.waiting');
    assert(/新版/.test(waitText) && /手动输入/.test(waitText), '等待室未展示新版/手动输入');
    await assertNoOverflow(host.page, 'waiting@390');

    await joinRoom(g1, code, '甲' + suffix);
    g1.seat = await g1.page.evaluate(() => LQN.getSeat());
    assert(g1.seat === 1, 'guest1 座位应为 1，实际 ' + g1.seat);
    bySeat[1] = g1;
    await host.page.waitForFunction(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.seats && v.seats.length === 2;
    }, null, { timeout: 30000 });
    await host.page.waitForFunction(() => {
      const b = document.querySelector('[data-act="start-game"]');
      return b && b.disabled;
    }, null, { timeout: 15000 });
    assert(/还差\s*1\s*位/.test(await host.page.textContent('#hostHintText')), '2 人时提示未显示还差 1 位');
    assert(!(await g1.page.isVisible('[data-act="start-game"]')), '成员不应看到开局按钮');
    const g1Wait = await g1.page.textContent('.screen.waiting');
    assert(/房主可改/.test(g1Wait), '成员等待室未显示设置归属提示');
    assert(/新版/.test(g1Wait) && /手动输入/.test(g1Wait), '成员等待室未展示新版/手动输入');

    await host.page.click('.screen.waiting [data-act="set-turn"][data-v="30"]');
    await waitFor(() => g1.page.evaluate(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.pending ? v.pending.turnSeconds : -1;
    }), v => v === 30, 'guest1 pending turnSeconds=30', 30000);
    await g1.page.waitForFunction(() => /30\s*秒/.test(document.body.innerText), null, { timeout: 15000 });
    await host.page.click('.screen.waiting [data-act="set-turn"][data-v="0"]');
    await waitFor(() => g1.page.evaluate(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.pending ? v.pending.turnSeconds : -1;
    }), v => v === 0, 'guest1 pending turnSeconds=0', 30000);
    await g1.page.waitForFunction(() => /不限时/.test(document.body.innerText), null, { timeout: 15000 });
    await host.page.waitForFunction(() => {
      const chip = document.querySelector('#waitChips');
      return chip && /不限时/.test(chip.innerText);
    }, null, { timeout: 15000 });
    // 显式切回线上文字，供本场景完整验证文字叙事流程
    await host.page.click('.screen.waiting [data-act="set-narrate-mode"][data-v="text"]');
    await waitFor(() => g1.page.evaluate(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.pending ? v.pending.narrateMode : '';
    }), v => v === 'text', 'guest1 pending narrateMode=text', 30000);
    await host.page.waitForFunction(() => {
      const chip = document.getElementById('waitChips');
      const btn = document.querySelector('[data-act="set-narrate-mode"][data-v="text"]');
      return chip && /叙事：线上文字/.test(chip.innerText) && btn && btn.getAttribute('aria-pressed') === 'true';
    }, null, { timeout: 15000 });

    await joinRoom(g2, code, '乙' + suffix);
    g2.seat = await g2.page.evaluate(() => LQN.getSeat());
    assert(g2.seat === 2, 'guest2 座位应为 2，实际 ' + g2.seat);
    bySeat[2] = g2;
    await host.page.waitForFunction(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.seats && v.seats.length === 3 && v.canStart === true;
    }, null, { timeout: 30000 });
    await host.page.waitForFunction(() => {
      const b = document.querySelector('[data-act="start-game"]');
      return b && !b.disabled;
    }, null, { timeout: 15000 });
    assert(/人齐了/.test(await host.page.textContent('#hostHintText')), '3 人时提示未显示人齐了');
    await shot(host.page, 'waiting-3p-host');

    await host.page.click('[data-act="start-game"]');
    await host.page.waitForSelector('.screen.playing', { timeout: 30000 });
    await g1.page.waitForSelector('.screen.playing', { timeout: 30000 });
    await g2.page.waitForSelector('.screen.playing', { timeout: 30000 });

    const sStart = await waitS(host, s => s.phase === 'playing' && s.phaseName === 'narrate', 'host game started');
    assert(sStart.ruleset === 'modern', '开局规则不是 modern: ' + sStart.ruleset);
    assert(sStart.settings && sStart.settings.ruleset === 'modern', 'settings.ruleset 不是 modern');
    assert(sStart.settings.turnSeconds === 0, 'settings.turnSeconds 应为 0');
    assert(sStart.settings.narrateMode === 'text', '本场景应显式使用线上文字: ' + JSON.stringify(sStart.settings));
    assert(Array.isArray(sStart.seatNames) && sStart.seatNames.length === 3, '开局座位数异常');
    assert(sStart.rounds === 3, '3 人局总轮数应为 3，实际 ' + sStart.rounds);
    assert(sStart.gameNo === 1, '首局 gameNo 应为 1');
    for (const seat of [0, 1, 2]) {
      const hand = (sStart.hands && sStart.hands[seat]) || [];
      assert(hand.length === 6, '座位 ' + seat + ' 初始手牌应为 6 张，实际 ' + hand.length);
    }
    await waitS(g1, s => s.phase === 'playing' && s.phaseName === 'narrate' && Number(s.gameNo) === 1, 'guest1 started');
    await waitS(g2, s => s.phase === 'playing' && s.phaseName === 'narrate' && Number(s.gameNo) === 1, 'guest2 started');
    await assertNoOverflow(host.page, 'playing@390');
    await shot(host.page, 'playing-narrate-start');

    // 成员刷新恢复：保留座位与对局状态
    await g2.page.reload({ waitUntil: 'domcontentloaded' });
    await g2.page.waitForSelector('.screen.playing', { timeout: 30000 });
    await g2.page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 15000 });
    const restoredSeat = await g2.page.evaluate(() => LQN.getSeat());
    assert(restoredSeat === 2, '刷新后座位应保持 2，实际 ' + restoredSeat);
    const restored = await stateOf(g2);
    assert(restored && restored.phase === 'playing' && restored.phaseName === 'narrate', '刷新后未恢复对局');
    assert(Number(restored.gameNo) === 1, '刷新后 gameNo 异常');
    assert(((restored.hands && restored.hands[2]) || []).length > 0, '刷新后手牌缺失');
    console.log('[B] create / join / waiting / start / reload restore OK');

    // 完整对局循环：按房主权威状态驱动当前行动者操作，直到终局
    let didInvalidGuess = false;
    let didCorrectGuess = false;
    let didPass = false;
    let didPatchCheck = false;
    let sawStoryGap = false;
    let sawRecapGap = false;
    let sawRecallHands = false;
    let loops = 0;
    while (loops < 1200) {
      loops += 1;
      const hs = await stateOf(host);
      if (!hs) throw new Error('房主状态丢失');
      if (hs.phase === 'finished') break;
      if (hs.phase !== 'playing') { await sleep(120); continue; }
      if (hs.gap) {
        if (!sawStoryGap && hs.gap.kind === 'nextStory') {
          await host.page.waitForSelector('.screen.playing .story-gap-card [data-gap-countdown]', { timeout: 5000 });
          const sec = ((await host.page.textContent('.story-gap-card [data-gap-countdown]')) || '').trim();
          assert(/^\d+$/.test(sec), '故事停顿倒计时异常: ' + sec);
          const gapText = await host.page.textContent('.story-gap-card');
          assert(/秒后由房主/.test(gapText), '故事停顿提示缺少房主推进说明: ' + gapText.slice(0, 160));
          sawStoryGap = true;
        }
        if (!sawRecapGap && hs.gap.kind === 'recallEnd') {
          await host.page.waitForSelector('.screen.playing .recap-modal', { timeout: 5000 });
          const recapText = await host.page.textContent('.screen.playing .recap-modal');
          assert(/本轮回忆结算/.test(recapText), '结算弹窗标题异常: ' + recapText.slice(0, 120));
          assert(/结算原因/.test(recapText), '结算弹窗缺少结算原因: ' + recapText.slice(0, 160));
          assert(/秒后/.test(recapText), '结算弹窗缺少停顿倒计时: ' + recapText.slice(0, 160));
          assert(/张/.test(recapText), '结算弹窗缺少本轮获得卡牌: ' + recapText.slice(0, 160));
          sawRecapGap = true;
        }
        await sleep(120);
        continue;
      }
      const p = hs.pending;
      if (!p) { await sleep(120); continue; }
      const actor = bySeat[p.seat];
      assert(actor, '未知行动座位: ' + p.seat);
      const expectedKind = p.kind;
      const expectedNonce = p.nonce;
      const expectedSeat = p.seat;
      const oldKey = pendingKey(hs);

      await waitS(actor, s => s.phase === 'playing' && s.pending
        && s.pending.kind === expectedKind && s.pending.seat === expectedSeat
        && s.pending.nonce === expectedNonce, 'actor ready ' + expectedKind + '@seat' + expectedSeat);

      if (expectedKind === 'playCard') {
        await actor.page.waitForSelector('.screen.playing [data-act="pick-card"]:not([disabled])', { timeout: 25000 });
        if (!didPatchCheck) {
          didPatchCheck = true;
          await actor.page.evaluate(() => {
            window.__lqRefs = {
              root: document.querySelector('.screen.playing'),
              focus: document.getElementById('playFocus'),
              middle: document.getElementById('playMiddle'),
              journal: document.getElementById('playJournal'),
              action: document.getElementById('playAction')
            };
          });
          await actor.page.waitForSelector('.screen.playing [data-act="pick-card"]:not([disabled])', { timeout: 20000 });
          const firstCard = actor.page.locator('.screen.playing [data-act="pick-card"]:not([disabled])').first();
          await firstCard.click();
          await actor.page.waitForSelector('#storyInput');
          await actor.page.fill('#storyInput', '局部刷新检查，小驴走过木桥');
          const checkRefs = () => actor.page.evaluate(() => {
            const r = window.__lqRefs;
            return {
              root: r.root === document.querySelector('.screen.playing') && document.contains(r.root),
              focus: r.focus === document.getElementById('playFocus'),
              middle: r.middle === document.getElementById('playMiddle'),
              journal: r.journal === document.getElementById('playJournal'),
              action: r.action === document.getElementById('playAction')
            };
          });
          const localRefs = await actor.page.evaluate(() => {
            const r = window.__lqRefs;
            const btn = document.querySelector('.screen.playing [data-act="submit-card"]');
            if (btn) btn.click();
            const a = document.querySelector('.screen.playing .action-card.is-waiting');
            return {
              waiting: !!a && /词卡已打出/.test(a.textContent),
              root: r.root === document.querySelector('.screen.playing') && document.contains(r.root),
              focus: r.focus === document.getElementById('playFocus'),
              middle: r.middle === document.getElementById('playMiddle'),
              journal: r.journal === document.getElementById('playJournal'),
              action: r.action === document.getElementById('playAction')
            };
          });
          assert(localRefs.waiting, '打出后未进入词卡已打出等待态');
          assert(localRefs.root && localRefs.focus && localRefs.middle && localRefs.journal && localRefs.action,
            '打出词卡后等待房主同步阶段应局部更新: ' + JSON.stringify(localRefs));
          await waitFor(async () => {
            const s = await stateOf(actor);
            return s ? pendingKey(s) : '';
          }, k => k !== oldKey || /finished/.test(k), 'local play partial refresh after host sync', 30000);
          const syncRefs = await checkRefs();
          assert(syncRefs.root && syncRefs.focus && syncRefs.middle && syncRefs.journal && syncRefs.action,
            '同步下一张词卡后应局部更新: ' + JSON.stringify(syncRefs));
        } else {
          await actPlayCard(actor);
        }
      } else if (expectedKind === 'guess') {
        if (!didInvalidGuess) {
          didInvalidGuess = true;
          const p_ = actor.page;
          await p_.waitForSelector('#guessInput');
          if (!sawRecallHands) {
            const handCounts = await p_.evaluate(() => {
              const rows = Array.from(document.querySelectorAll('.recall-hands .recall-hand-row'));
              return rows.map(r => Number((r.querySelector('.recall-hand-count b') || {}).textContent || '0'));
            });
            assert(handCounts.length === 3, '回忆阶段应展示 3 位玩家的手牌数量，实际 ' + JSON.stringify(handCounts));
            assert(handCounts.every(n => n > 0), '回忆阶段各家手牌数量应大于 0: ' + JSON.stringify(handCounts));
            sawRecallHands = true;
          }
          const ui = await p_.evaluate(() => {
            const card = document.querySelector('.screen.playing .action-card');
            const input = document.querySelector('#guessInput');
            const acts = card ? Array.from(card.querySelectorAll('[data-act]')).map(e => e.getAttribute('data-act')) : [];
            return {
              hasInput: !!input && input.tagName === 'INPUT' && input.type === 'text',
              acts: acts,
            };
          });
          assert(ui.hasInput, '回忆阶段缺少手动输入框 #guessInput');
          assert(!ui.acts.some(a => /candidate|pick-guess|word-option|guess-choice/i.test(a || '')), '回忆阶段不应存在候选词按钮: ' + JSON.stringify(ui.acts));
          await shot(actor.page, 'playing-recall-manual-input');
          await actGuess(actor, '绝对不是词库里的词');
          await actor.page.waitForFunction(() => {
            const t = document.getElementById('toastLayer');
            return !!t && /词库里没有这个词/.test(t.innerText);
          }, null, { timeout: 10000 });
          const afterBad = await stateOf(host);
          assert(pendingKey(afterBad) === oldKey, '无效词不应推进对局状态');
          const rs = await stateOf(actor);
          if (rs && rs.recall) {
            const target = rs.recall.cards.find(id => rs.recall.holders[id] !== expectedSeat
              && !(rs.recall.named || []).includes(id)
              && !(rs.recall.out || []).includes(id));
            assert(target, '回忆阶段找不到可猜的目标词');
            const word = await actor.page.evaluate(id => LQG.cardZh(id), target);
            assert(word, '目标词卡无中文词: ' + target);
            await actGuess(actor, word);
            didCorrectGuess = true;
            const afterCorrect = await waitS(host, s => !!(s.recall && (s.recall.named || []).indexOf(target) >= 0),
              'correct guess accepted by host');
            const wb = afterCorrect.recall.wonBy && afterCorrect.recall.wonBy[target];
            assert(wb && wb.seat === expectedSeat && wb.holder === afterCorrect.recall.holders[target],
              '猜中未记录获得来源: ' + JSON.stringify(wb));
            await host.page.waitForFunction(() => {
              const named = document.querySelector('.recall-named');
              const toast = document.getElementById('toastLayer');
              return named && /从/.test(named.innerText) && /手中获得/.test(named.innerText)
                && toast && /猜中/.test(toast.innerText) && /手中获得/.test(toast.innerText);
            }, null, { timeout: 10000 });
          } else {
            throw new Error('回忆阶段状态缺失 recall');
          }
        } else {
          await actPass(actor);
          didPass = true;
        }
      } else {
        throw new Error('未知 pending.kind: ' + expectedKind);
      }

      await waitFor(async () => {
        const s = await stateOf(host);
        return s ? pendingKey(s) : '';
      }, k => k !== oldKey || /finished/.test(k), 'state advance after ' + expectedKind + ' seat' + expectedSeat, 30000);
    }
    assert(loops < 1200, '对局循环次数超限，可能卡住');
    assert(sawStoryGap, '未观察到故事轮间停顿界面');
    assert(sawRecapGap, '未观察到回忆结算弹窗');
    assert(sawRecallHands, '未观察到回忆阶段各家手牌数量');

    const hostFin = await waitS(host, s => s.phase === 'finished' && s.phaseName === 'done', 'host finished');
    await g1.page.waitForSelector('.screen.finished', { timeout: 30000 });
    await g2.page.waitForSelector('.screen.finished', { timeout: 30000 });
    await waitS(g1, s => s.phase === 'finished', 'guest1 finished');
    await waitS(g2, s => s.phase === 'finished', 'guest2 finished');
    assert(didInvalidGuess && didCorrectGuess && didPass, '回忆阶段未完整覆盖无效词/猜中/跳过');
    assert(hostFin.result === 'done', '终局 result 应为 done，实际 ' + hostFin.result);
    assert(Array.isArray(hostFin.rankings) && hostFin.rankings.length === 3, '终局排名应有 3 人');
    assert(Array.isArray(hostFin.winners) && hostFin.winners.length >= 1, '终局应有获胜者');
    assert(Object.keys(hostFin.scores || {}).length === 3, '终局 scores 应有 3 个座位');
    assert((hostFin.rankings || []).every(r => r.name), '终局排名缺少昵称');
    for (const c of [host, g1, g2]) {
      const rows = await c.page.locator('.screen.finished .rank-row').count();
      assert(rows === 3, c.tag + ' 排名行数应为 3，实际 ' + rows);
      const txt = await c.page.textContent('.screen.finished');
      assert(/最终排名/.test(txt) && /获胜/.test(txt), c.tag + ' 结算页文案缺失');
      await assertNoOverflow(c.page, c.tag + ' finished@390');
    }
    const hostRematchVisible = await host.page.isVisible('.screen.finished [data-act="rematch"]');
    const g1RematchVisible = await g1.page.isVisible('.screen.finished [data-act="rematch"]');
    assert(hostRematchVisible, '房主结算页缺少再来一局按钮');
    assert(!g1RematchVisible, '成员结算页不应出现再来一局按钮');
    await shot(host.page, 'finished-host');
    console.log('[B] full game to finish OK (loops=' + loops + ')');

    // 再来一局
    await host.page.click('.screen.finished [data-act="rematch"]');
    const rematch = await waitS(host, s => s.phase === 'playing' && Number(s.gameNo) === 2, 'host rematch started');
    assert(rematch.phaseName === 'narrate', '重开后应进入叙事阶段');
    assert(Object.keys(rematch.scores || {}).every(k => rematch.scores[k] === 0), '重开后分数未清零');
    for (const seat of [0, 1, 2]) {
      const hand = (rematch.hands && rematch.hands[seat]) || [];
      assert(hand.length === 6, '重开后座位 ' + seat + ' 手牌应为 6 张');
    }
    await waitS(g1, s => s.phase === 'playing' && Number(s.gameNo) === 2, 'guest1 rematch');
    await waitS(g2, s => s.phase === 'playing' && Number(s.gameNo) === 2, 'guest2 rematch');
    await g1.page.waitForSelector('.screen.playing', { timeout: 30000 });
    await g2.page.waitForSelector('.screen.playing', { timeout: 30000 });
    console.log('[B] rematch OK');

    // 成员离席：房主标记 departed，对局继续
    await g2.page.click('.screen.playing [data-act="leave-room"]');
    await g2.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await g2.page.click('#sheetPanel [data-act="confirm-ok"]');
    await g2.page.waitForSelector('.screen.landing', { timeout: 30000 });
    await waitS(host, s => s.phase === 'playing' && Array.isArray(s.departed) && s.departed.indexOf(2) >= 0, 'host departed includes seat2', 40000);
    await waitS(g1, s => Array.isArray(s.departed) && s.departed.indexOf(2) >= 0, 'guest1 sees departed seat2', 40000);
    assert(await host.page.isVisible('.screen.playing'), '成员离席后房主不应离开对局');
    console.log('[B] member leave handled OK');

    // 房主离开：房间解散，成员收到状态页
    await host.page.click('.screen.playing [data-act="leave-room"]');
    await host.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await host.page.click('#sheetPanel [data-act="confirm-ok"]');
    await host.page.waitForSelector('.screen.landing', { timeout: 30000 });
    await g1.page.waitForSelector('.screen.status-page', { timeout: 40000 });
    const statusText = await g1.page.textContent('.screen.status-page');
    assert(/房主离开了房间/.test(statusText), '房主离开后成员状态页文案异常: ' + statusText.slice(0, 120));
    await shot(g1.page, 'host-left-status');
    console.log('[B] host leave / room closed OK');
  } finally {
    for (const c of Object.values(clients)) {
      try { await c.ctx.close(); } catch (e) {}
    }
  }
  return { host, g1, g2 };
}

async function scenarioC(browser) {
  const suffix = rand();
  const clients = {};
  const bySeat = {};
  let host, g1, g2;
  try {
    host = await boot(browser, 'C-host');
    g1 = await boot(browser, 'C-guest1');
    g2 = await boot(browser, 'C-guest2');
    clients.host = host; clients.g1 = g1; clients.g2 = g2;

    const code = await createRoom(host, '语音主' + suffix);
    host.seat = 0;
    bySeat[0] = host;
    await joinRoom(g1, code, '语音甲' + suffix);
    g1.seat = 1;
    bySeat[1] = g1;
    await host.page.waitForFunction(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.seats && v.seats.length === 2;
    }, null, { timeout: 30000 });

    // 默认线下语音
    assert((await host.page.getAttribute('[data-act="set-narrate-mode"][data-v="voice"]', 'aria-pressed')) === 'true', '默认叙事模式应为线下语音');
    assert((await host.page.getAttribute('[data-act="set-narrate-mode"][data-v="text"]', 'aria-pressed')) === 'false', '默认线上文字按钮不应选中');
    await host.page.waitForFunction(() => /叙事：线下语音/.test(document.getElementById('waitChips').innerText), null, { timeout: 15000 });
    assert((await g1.page.locator('[data-act="set-narrate-mode"]').count()) === 0, '成员不应看到叙事模式切换按钮');
    const g1Default = await g1.page.textContent('.screen.waiting');
    assert(/叙事模式/.test(g1Default) && /线下语音/.test(g1Default), '成员等待室未展示线下语音叙事模式');
    assert(/线下语音模式/.test(await g1.page.textContent('#voiceNote')), '成员等待室未展示线下语音说明');

    // 成员加入 / 退出只局部更新座位，不整页替换
    const gx = await boot(browser, 'C-temp');
    clients.gx = gx;
    await host.page.evaluate(() => { window.__waitRoot = document.querySelector('.screen.waiting'); });
    await g1.page.evaluate(() => { window.__waitRoot = document.querySelector('.screen.waiting'); });
    await joinRoom(gx, code, '路过' + suffix);
    await host.page.waitForFunction(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.seats && v.seats.length === 3;
    }, null, { timeout: 30000 });
    await host.page.waitForFunction(() => window.__waitRoot === document.querySelector('.screen.waiting')
      && document.getElementById('seatGrid') && /路过/.test(document.getElementById('seatGrid').innerText), null, { timeout: 15000 });
    await g1.page.waitForFunction(() => window.__waitRoot === document.querySelector('.screen.waiting')
      && document.getElementById('seatGrid') && /路过/.test(document.getElementById('seatGrid').innerText), null, { timeout: 15000 });
    await gx.page.click('.screen.waiting [data-act="leave-room"]');
    await gx.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await gx.page.click('#sheetPanel [data-act="confirm-ok"]');
    await gx.page.waitForSelector('.screen.landing', { timeout: 30000 });
    await host.page.waitForFunction(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.seats && v.seats.length === 2;
    }, null, { timeout: 30000 });
    await host.page.waitForFunction(() => window.__waitRoot === document.querySelector('.screen.waiting')
      && document.getElementById('seatCountLabel') && /2 \/ 6/.test(document.getElementById('seatCountLabel').innerText)
      && !/路过/.test(document.getElementById('seatGrid').innerText), null, { timeout: 15000 });
    await g1.page.waitForFunction(() => window.__waitRoot === document.querySelector('.screen.waiting')
      && document.getElementById('seatCountLabel') && /2 \/ 6/.test(document.getElementById('seatCountLabel').innerText), null, { timeout: 15000 });
    console.log('[C] waiting seats patch without full rerender OK');

    // 切到线下语音并同步成员
    await host.page.click('[data-act="set-narrate-mode"][data-v="voice"]');
    await waitFor(() => g1.page.evaluate(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.pending ? v.pending.narrateMode : '';
    }), v => v === 'voice', 'guest1 pending narrateMode=voice', 30000);
    await host.page.waitForFunction(() => {
      const chip = document.getElementById('waitChips');
      const btn = document.querySelector('[data-act="set-narrate-mode"][data-v="voice"]');
      return chip && /叙事：线下语音/.test(chip.innerText) && btn && btn.getAttribute('aria-pressed') === 'true';
    }, null, { timeout: 15000 });
    assert(/线下语音：玩家面对面或用语音描述故事/.test(await host.page.textContent('#narrateModeNote')), '房主线下语音说明异常');
    assert(/线下语音模式/.test(await host.page.textContent('#voiceNote')), '房主线下语音底部说明异常');
    await g1.page.waitForFunction(() => {
      const chip = document.getElementById('waitChips');
      const box = document.getElementById('waitingSettings');
      const note = document.getElementById('voiceNote');
      return chip && /叙事：线下语音/.test(chip.innerText)
        && box && /叙事模式/.test(box.innerText) && /线下语音/.test(box.innerText)
        && note && /线下语音模式/.test(note.innerText);
    }, null, { timeout: 15000 });

    // 切到线上文字并同步成员，再切回线下语音
    await host.page.click('[data-act="set-narrate-mode"][data-v="text"]');
    await waitFor(() => g1.page.evaluate(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.pending ? v.pending.narrateMode : '';
    }), v => v === 'text', 'guest1 pending narrateMode=text', 30000);
    await host.page.waitForFunction(() => {
      const chip = document.getElementById('waitChips');
      const btn = document.querySelector('[data-act="set-narrate-mode"][data-v="text"]');
      return chip && /叙事：线上文字/.test(chip.innerText) && btn && btn.getAttribute('aria-pressed') === 'true';
    }, null, { timeout: 15000 });
    assert(/线上文字：玩家在叙事阶段用输入框续写故事/.test(await host.page.textContent('#narrateModeNote')), '房主线上文字说明异常');
    assert(/线上文字模式/.test(await host.page.textContent('#voiceNote')), '房主线上文字底部说明异常');
    await g1.page.waitForFunction(() => {
      const chip = document.getElementById('waitChips');
      const box = document.getElementById('waitingSettings');
      const note = document.getElementById('voiceNote');
      return chip && /叙事：线上文字/.test(chip.innerText)
        && box && /叙事模式/.test(box.innerText) && /线上文字/.test(box.innerText)
        && note && /线上文字模式/.test(note.innerText);
    }, null, { timeout: 15000 });
    await host.page.click('[data-act="set-narrate-mode"][data-v="voice"]');
    await waitFor(() => g1.page.evaluate(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.pending ? v.pending.narrateMode : '';
    }), v => v === 'voice', 'guest1 pending narrateMode=voice again', 30000);
    await g1.page.waitForFunction(() => /叙事：线下语音/.test(document.getElementById('waitChips').innerText), null, { timeout: 15000 });
    await shot(g1.page, 'waiting-voice-mode');
    console.log('[C] waiting narrate mode toggle OK');

    await joinRoom(g2, code, '语音乙' + suffix);
    g2.seat = 2;
    bySeat[2] = g2;
    await host.page.waitForFunction(() => {
      const v = LQN.getRoomView && LQN.getRoomView();
      return v && v.seats && v.seats.length === 3 && v.canStart === true
        && v.pending && v.pending.narrateMode === 'voice';
    }, null, { timeout: 30000 });
    await host.page.click('[data-act="start-game"]');
    await host.page.waitForSelector('.screen.playing', { timeout: 30000 });
    await g1.page.waitForSelector('.screen.playing', { timeout: 30000 });
    await g2.page.waitForSelector('.screen.playing', { timeout: 30000 });

    const sStart = await waitS(host, s => s.phase === 'playing' && s.phaseName === 'narrate', 'voice host started');
    assert(sStart.settings && sStart.settings.narrateMode === 'voice', '线下语音开局 settings.narrateMode 应为 voice: ' + JSON.stringify(sStart.settings));
    await waitS(g1, s => s.phase === 'playing' && s.settings && s.settings.narrateMode === 'voice', 'guest1 voice settings');
    await waitS(g2, s => s.phase === 'playing' && s.settings && s.settings.narrateMode === 'voice', 'guest2 voice settings');
    assert(/叙事：线下语音/.test(await host.page.textContent('.screen.playing')), '对局页未展示线下语音叙事标签');
    await shot(host.page, 'playing-voice-narrate');

    // 27 步叙事：全程无故事输入框，空文本出牌，直到进入回忆
    let loops = 0;
    let sawWaitText = false;
    let checkedEmptyLine = false;
    let sawVoiceStoryGap = false;
    while (loops < 400) {
      loops += 1;
      const hs = await stateOf(host);
      if (!hs) throw new Error('语音局房主状态丢失');
      if (hs.recall || hs.phase !== 'playing') break;
      if (hs.gap) {
        if (!sawVoiceStoryGap && hs.gap.kind === 'nextStory') {
          await host.page.waitForSelector('.screen.playing .story-gap-card [data-gap-countdown]', { timeout: 25000 });
          const gapText = await host.page.textContent('.story-gap-card');
          assert(/秒后由房主/.test(gapText), '语音局故事停顿提示异常: ' + gapText.slice(0, 160));
          sawVoiceStoryGap = true;
        }
        await sleep(120);
        continue;
      }
      const p = hs.pending;
      if (!p) { await sleep(120); continue; }
      assert(p.kind === 'playCard', '语音叙事阶段 pending 应为 playCard，实际 ' + p.kind);
      const actor = bySeat[p.seat];
      assert(actor, '未知行动座位: ' + p.seat);
      const oldKey = pendingKey(hs);
      await waitS(actor, s => s.phase === 'playing' && s.pending
        && s.pending.kind === 'playCard' && s.pending.seat === p.seat
        && s.pending.nonce === p.nonce, 'voice actor ready seat' + p.seat);

      if (!sawWaitText) {
        const other = [0, 1, 2].filter(s => s !== p.seat).map(s => bySeat[s]).filter(Boolean)[0];
        if (other) {
          await other.page.waitForFunction(() => {
            const card = document.querySelector('.screen.playing .action-card.is-waiting');
            return card && /线下语音描述中/.test(card.innerText);
          }, null, { timeout: 15000 });
          sawWaitText = true;
        }
      }
      await actPlayVoice(actor);
      await waitFor(async () => {
        const s = await stateOf(host);
        return s ? pendingKey(s) : '';
      }, k => k !== oldKey || /finished/.test(k), 'voice state advance after playCard seat' + p.seat, 30000);

      if (!checkedEmptyLine) {
        const after = await stateOf(host);
        const line = (after.journal || []).filter(e => e && e.kind === 'narrateLine').pop();
        assert(line && line.text === '', '线下语音叙事线应记录空文本: ' + JSON.stringify(line));
        checkedEmptyLine = true;
      }
    }
    const enterRecall = await waitS(host, s => !!s.recall && s.pending && s.pending.kind === 'guess', 'voice entered recall', 30000);
    assert(checkedEmptyLine && sawWaitText, '语音叙事过程覆盖不完整');
    assert(sawVoiceStoryGap, '线下语音局未观察到故事轮间停顿');
    assert(enterRecall.storiesModern.length === 3, '语音局应完成 3 个故事，实际 ' + enterRecall.storiesModern.length);
    enterRecall.storiesModern.forEach((st, i) => {
      assert(st.lines && st.lines.length === 9, '故事 ' + i + ' 行数应为 9');
      assert(st.lines.every(l => l.text === ''), '故事 ' + i + ' 应保留空文本行');
      assert(/线下语音描述/.test(st.text), '故事 ' + i + ' 缺少线下语音文本兜底');
    });
    await g1.page.waitForSelector('.screen.playing .recall-card', { timeout: 15000 });
    assert(!(await g1.page.evaluate(() => !!document.querySelector('.recall-story'))), '回忆阶段不应展示 .recall-story 区域');

    // 回忆阶段仍需手动输入猜词
    const rp = enterRecall.pending;
    const guesser = bySeat[rp.seat];
    await waitS(guesser, s => s.phase === 'playing' && s.pending && s.pending.kind === 'guess'
      && s.pending.seat === rp.seat && s.pending.nonce === rp.nonce, 'voice guesser ready');
    const guessUi = await guesser.page.evaluate(() => {
      const card = document.querySelector('.screen.playing .action-card');
      const input = document.querySelector('#guessInput');
      const acts = card ? Array.from(card.querySelectorAll('[data-act]')).map(e => e.getAttribute('data-act')) : [];
      return { hasInput: !!input && input.tagName === 'INPUT' && input.type === 'text', acts };
    });
    assert(guessUi.hasInput, '线下语音回忆阶段缺少手动输入框 #guessInput');
    assert(!guessUi.acts.some(a => /candidate|pick-guess|word-option|guess-choice/i.test(a || '')), '回想阶段不应存在候选词按钮');
    const target = enterRecall.recall.cards.find(id => enterRecall.recall.holders[id] !== rp.seat
      && !(enterRecall.recall.named || []).includes(id)
      && !(enterRecall.recall.out || []).includes(id));
    assert(target, '语音局回忆阶段找不到可猜目标词');
    const word = await guesser.page.evaluate(id => LQG.cardZh(id), target);
    await actGuess(guesser, word);
    await waitS(host, s => s.recall && (s.recall.named || []).indexOf(target) >= 0, 'voice manual guess accepted', 30000);
    await shot(guesser.page, 'playing-voice-recall');
    console.log('[C] offline voice narrate + manual recall OK (loops=' + loops + ')');

    // 清理：房主离开解散房间
    await host.page.click('.screen.playing [data-act="leave-room"]');
    await host.page.waitForSelector('#sheetPanel [data-act="confirm-ok"]');
    await host.page.click('#sheetPanel [data-act="confirm-ok"]');
    await host.page.waitForSelector('.screen.landing', { timeout: 30000 });
    await g1.page.waitForSelector('.screen.status-page', { timeout: 40000 });
    console.log('[C] cleanup room closed OK');
  } finally {
    for (const c of Object.values(clients)) {
      try { await c.ctx.close(); } catch (e) {}
    }
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await scenarioA(browser);
    await scenarioB(browser);
    await scenarioC(browser);
    assert(problems.length === 0, '页面错误汇总:\n' + JSON.stringify(problems, null, 2));
    console.log('E2E PASS');
  } catch (e) {
    try { console.error('PROBLEMS:', JSON.stringify(problems, null, 2)); } catch (e2) {}
    console.error('E2E FAIL:', e && e.stack ? e.stack : e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
