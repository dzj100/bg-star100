/* 《女巫的毒药》端到端走查。运行：node test-shot.js
   390×844 手机视口 + 320×568 小屏；逐阶段截图；收集 console / pageerror。
   自动打完一局：翻牌、购买、技能、道具、窥视、二选一、解毒剂都走到。 */
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');
const WP = require('./game.js');

const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const SHOTS = path.join(DIR, 'shots');

let pass = 0, fail = 0;
const fails = [];
function ok(msg, cond, extra) {
  if (cond) pass++;
  else { fail++; fails.push(msg); console.log('  ✗ ' + msg + (extra ? ' — ' + extra : '')); }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

function startServer() {
  const server = http.createServer(function (req, res) {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT)) { res.statusCode = 403; res.end('forbidden'); return; }
    fs.readFile(file, function (err, buf) {
      if (err) { res.statusCode = 404; res.end('not found'); return; }
      res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
      res.end(buf);
    });
  });
  return new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', function () { resolve({ server: server, port: server.address().port }); });
  });
}

async function open(browser, base, vw, vh) {
  const page = await browser.newPage({
    viewport: { width: vw || 390, height: vh || 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => {
    const t = m.type();
    if (t === 'error') errs.push('console: ' + m.text());
  });
  await page.goto(base + '/witch-poison/index.html');
  await page.waitForFunction(() => document.getElementById('btnStart'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  page.__errs = errs;
  return page;
}

async function shot(page, name) {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS);
  try { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }
  catch (e) { console.log('      · 截图失败 ' + name + ': ' + e.message); }
}

const visible = (page, sel) => page.evaluate(s => {
  const el = document.querySelector(s);
  return !!el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
}, sel);

/* ---------- 构造确定性局面，经 localStorage 注入 UI ---------- */

function cardOf(key) {
  const f = WP.FOODS[key];
  return {
    key: key, kind: f.kind, name: f.name, emoji: f.emoji, points: f.points,
    effect: f.effect, badge: f.badge, faceUp: false, discarded: false
  };
}

function baseState(seed) {
  return WP.newGame({
    playerCount: 3, seed: seed || 7,
    names: ['阿甲', '阿乙', '阿丙'], avatars: ['🐱', '🦊', '🐰']
  });
}

function resetTurn(s, pi) {
  s.turn = pi;
  s.acting = pi;
  s.phase = 'playing';
  s.actionUsed = false;
  s.flippedThisTurn = false;
  s.extraFlip = false;
  s.forceEndTurn = false;
  s.pending = null;
  s.magicianCharges = 0;
  s.players.forEach(function (p) { p.skillActive = false; });
  return s;
}

async function injectState(page, st) {
  const raw = JSON.stringify(st);
  await page.evaluate(function (json) {
    localStorage.setItem('witch-poison-state', json);
  }, raw);
  await page.reload();
  await page.waitForFunction(() => {
    const b = document.getElementById('btnContinue');
    return b && !b.classList.contains('hidden');
  });
  await page.click('#btnContinue');
  await page.waitForTimeout(420);
}

async function readState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('witch-poison-state')));
}

async function openHandAndUse(page, id) {
  await page.click('#actionbar [data-action="hand"]');
  await page.waitForTimeout(160);
  if (await page.$('#secOpen')) {
    await page.click('#secOpen');
    await page.waitForTimeout(160);
  }
  const el = await page.$('[data-use="' + id + '"]');
  if (el) { await el.click(); await page.waitForTimeout(240); }
  return !!el;
}

async function startGame(page, count, opts) {
  await page.click('#btnStart');
  await page.waitForTimeout(120);
  if (count) await page.click('[data-count="' + count + '"]');
  await page.click('#btnBegin');
  await page.waitForTimeout(500);
  const brief = !!(await page.$('#startGo'));
  if (brief && !(opts && opts.keepBrief)) {
    await page.click('#startGo');
    await page.waitForTimeout(180);
  }
  return brief;
}

/* 处理当前弹层；返回 true 表示处理过 */
async function handleModal(page) {
  const has = await page.$('#modalRoot .modal-backdrop');
  if (!has) return false;
  const click = async sel => {
    const el = await page.$(sel);
    if (!el) return false;
    await el.click();
    await page.waitForTimeout(140);
    return true;
  };
  if (await page.$('#startGo')) { await click('#startGo'); return true; }
  if (await page.$('#turnGo')) { await click('#turnGo'); return true; }
  if (await page.$('#secOpen')) { await click('#secOpen'); return true; }
  if (await page.$('.gift-card')) { await click('.gift-card'); return true; }
  if (await page.$('#modalRoot .target')) { await click('#modalRoot .target'); return true; }
  if (await page.$('#secClose3')) { await click('#secClose3'); return true; }
  if (await page.$('#secClose2')) { await click('#secClose2'); return true; }
  if (await page.$('#secClose')) { await click('#secClose'); return true; }
  if (await page.$('#mYes')) { await click('#mYes'); return true; }
  if (await page.$('#mNo')) { await click('#mNo'); return true; }
  if (await page.$('#tgtCancel')) { await click('#tgtCancel'); return true; }
  if (await page.$('#rulesOk')) { await click('#rulesOk'); return true; }
  if (await page.$('#rulesClose')) { await click('#rulesClose'); return true; }
  if (await page.$('#logClose')) { await click('#logClose'); return true; }
  if (await page.$('#piClose')) { await click('#piClose'); return true; }
  if (await page.$('#rNo')) { await click('#rNo'); return true; }
  return false;
}

async function playOneMove(page) {
  if (await handleModal(page)) return 'modal';

  const over = !(await page.evaluate(() => document.getElementById('screen-over').classList.contains('hidden')));
  if (over) return 'over';

  // 选择阶段：补足需要数量
  if (await page.$('[data-action="undoPick"]')) {
    const cell = await page.$('#board .cell.pickable');
    if (cell) { await cell.click(); await page.waitForTimeout(150); return 'pick'; }
    return 'stuck-pick';
  }

  // 已选中一张待翻牌
  if (await page.$('[data-action="confirmFlip"]')) {
    await page.click('[data-action="confirmFlip"]');
    await page.waitForTimeout(320);
    return 'flip';
  }

  if (await page.$('[data-action="viewOver"]')) {
    await page.click('[data-action="viewOver"]');
    await page.waitForTimeout(260);
    return 'overview';
  }

  // 用手牌里的主动道具（走完整遮挡页 → 使用 → 目标/二选一）
  const handBtn = await page.$('#actionbar [data-action="hand"]');
  if (handBtn) {
    const label = (await handBtn.textContent()) || '';
    const n = parseInt((label.match(/(\d+)/) || [0, 0])[1], 10);
    if (n > 0 && Math.random() < 0.75) {
      await handBtn.click();
      await page.waitForTimeout(160);
      if (await page.$('#secOpen')) {
        await page.click('#secOpen');
        await page.waitForTimeout(160);
      }
      const use = await page.$('#modalRoot [data-use]:not([disabled])');
      if (use) {
        await use.click();
        await page.waitForTimeout(240);
        return 'item';
      }
      if (await page.$('#secClose3')) { await page.click('#secClose3'); await page.waitForTimeout(120); }
    }
  }

  // 操作栏：技能 / 魔术师 / 购买 / 结束
  const actions = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('#actionbar [data-action]')).map(b => ({
      a: b.dataset.action, disabled: !!b.disabled
    }));
  });
  const enabled = n => actions.some(x => x.a === n && !x.disabled);

  if (enabled('magicianPeek') && Math.random() < 0.7) {
    await page.click('#actionbar [data-action="magicianPeek"]');
    await page.waitForTimeout(180);
    return 'magician';
  }
  if (enabled('skill')) {
    await page.click('#actionbar [data-action="skill"]');
    await page.waitForTimeout(180);
    return 'skill';
  }
  if (await page.$('[data-action="useAntidote"]')) {
    await page.click('[data-action="useAntidote"]');
    await page.waitForTimeout(220);
    return 'antidote';
  }
  if (await page.$('[data-action="buy"]')) {
    const buy = await page.$('#actionbar [data-action="buy"]:not([disabled])');
    if (buy) { await buy.click(); await page.waitForTimeout(260); return 'buy'; }
    await page.click('[data-action="skipBuy"]');
    await page.waitForTimeout(260);
    return 'skip';
  }
  if (await page.$('[data-action="declineAntidote"]')) {
    await page.click('[data-action="declineAntidote"]');
    await page.waitForTimeout(160);
    return 'decline';
  }

  const cell = await page.$('#board .cell.pickable');
  if (cell) { await cell.click(); await page.waitForTimeout(120); return 'select'; }
  return 'stuck';
}

(async () => {
  const { server, port } = await startServer();
  const base = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch();
  try {
    /* ---------- 1. 首页 / 规则 / 准备 ---------- */
    const page = await open(browser, base);
    ok('首页渲染', await visible(page, '#screen-landing'));
    ok('首页无继续按钮（无存档）', await page.evaluate(() => document.getElementById('btnContinue').classList.contains('hidden')));
    ok('首页默认药剂铺皮肤', await page.evaluate(() => document.documentElement.dataset.theme === 'herb'));
    ok('首页无旧品牌字样', (await page.textContent('body')).indexOf('\u611a\u4e50\u574a') < 0);
    await page.waitForTimeout(650);
    await shot(page, 'wp-landing');

    await page.click('#btnTheme');
    await page.waitForTimeout(220);
    ok('皮肤选择弹层', !!(await page.$('#modalRoot .theme-card')));
    ok('皮肤选择有两套', (await page.$$('#modalRoot .theme-card')).length === 2);
    ok('皮肤选择含奶油紫', ((await page.textContent('#modalRoot')) || '').indexOf('奶油紫') >= 0);
    await shot(page, 'wp-theme-sheet');
    await page.click('[data-theme-choice="lavender"]');
    await page.waitForTimeout(260);
    ok('切换到奶油紫', await page.evaluate(() => document.documentElement.dataset.theme === 'lavender'));
    ok('皮肤选择已关闭', !(await page.$('#modalRoot .modal-backdrop')));
    ok('皮肤已写入偏好', await page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem('witch-poison-prefs')).theme === 'lavender'; }
      catch (e) { return false; }
    }));
    await shot(page, 'wp-landing-lavender');
    await page.reload();
    await page.waitForFunction(() => document.getElementById('btnStart'));
    await page.waitForTimeout(200);
    ok('皮肤刷新后保持', await page.evaluate(() => document.documentElement.dataset.theme === 'lavender'));
    await page.click('#btnStart');
    await page.waitForTimeout(220);
    ok('准备页显示皮肤入口', await visible(page, '#btnThemeSetup'));
    await shot(page, 'wp-setup-lavender');
    await page.click('#btnThemeSetup');
    await page.waitForTimeout(180);
    ok('准备页可打开皮肤选择', (await page.$$('#modalRoot .theme-card')).length === 2);
    await page.click('#themeClose');
    await page.waitForTimeout(120);
    await page.click('#btnSetupBack');
    await page.waitForTimeout(160);
    await page.click('#btnTheme');
    await page.waitForTimeout(180);
    await page.click('[data-theme-choice="herb"]');
    await page.waitForTimeout(220);
    ok('可切回药剂铺', await page.evaluate(() => document.documentElement.dataset.theme === 'herb'));
    await page.waitForTimeout(400);

    const desktop = await open(browser, base, 1200, 800);
    await desktop.waitForTimeout(650);
    ok('桌面首页渲染', await visible(desktop, '#screen-landing'));
    ok('桌面首页窗口完整', await desktop.evaluate(() => {
      const card = document.querySelector('.land-window').getBoundingClientRect();
      return card.top >= 0 && card.bottom <= innerHeight && card.left >= 0 && card.right <= innerWidth;
    }));
    await shot(desktop, 'wp-landing-desktop');
    await desktop.close();

    const smallLanding = await open(browser, base, 320, 568);
    await smallLanding.waitForTimeout(650);
    ok('小屏首页渲染', await visible(smallLanding, '#screen-landing'));
    ok('小屏首页窗口完整可见', await smallLanding.evaluate(() => {
      const card = document.querySelector('.land-window').getBoundingClientRect();
      return card.top >= 0 && card.bottom <= innerHeight && card.left >= 0 && card.right <= innerWidth;
    }));
    await shot(smallLanding, 'wp-landing-small');

    await smallLanding.evaluate(st => localStorage.setItem('witch-poison-state', st), JSON.stringify(baseState(11)));
    await smallLanding.reload();
    await smallLanding.waitForFunction(() => !document.getElementById('btnContinue').classList.contains('hidden'));
    await smallLanding.waitForTimeout(650);
    ok('小屏继续上局布局完整', await smallLanding.evaluate(() => {
      const card = document.querySelector('.land-window').getBoundingClientRect();
      return card.top >= 0 && card.bottom <= innerHeight;
    }));
    await shot(smallLanding, 'wp-landing-small-continue');
    await smallLanding.close();

    await page.click('#btnRules');
    await page.waitForTimeout(220);
    ok('规则弹层打开', await visible(page, '#modalRoot .modal-backdrop'));
    ok('规则列出毒药', (await page.textContent('#rulesOk') ? await page.textContent('#modalRoot') : '').indexOf('女巫的毒药') >= 0);
    await shot(page, 'wp-rules');
    await page.click('#rulesOk');
    await page.waitForTimeout(160);

    await page.click('#btnStart');
    await page.waitForTimeout(220);
    ok('准备页显示', await visible(page, '#screen-setup'));
    await page.click('[data-count="4"]');
    await page.waitForTimeout(120);
    ok('4 人准备行', (await page.$$('.sp-row')).length === 4);
    await shot(page, 'wp-setup');

    await page.click('#btnBegin');
    await page.waitForTimeout(650);
    ok('开局配置弹窗出现', !!(await page.$('#startGo')));
    ok('开局配置列出 4 名玩家', (await page.$$('.brief-player')).length === 4);
    const briefText = (await page.textContent('#modalRoot')) || '';
    ok('开局配置含先手与技能', briefText.indexOf('先手') >= 0 && briefText.indexOf('本局配置') >= 0);
    await shot(page, 'wp-start-brief');
    await page.click('#startGo');
    await page.waitForTimeout(200);
    ok('开局配置可关闭', !(await page.$('#modalRoot .modal-backdrop')));
    await page.waitForTimeout(250);
    ok('开局不叠加轮转提示', !(await page.$('#turnGo')));
    ok('牌阵 25 格', (await page.$$('#board .cell')).length === 25);
    ok('对局显示皮肤入口', await visible(page, '#btnTheme2'));
    ok('牌阵为 5 列', await page.evaluate(() => getComputedStyle(document.getElementById('board')).gridTemplateColumns.split(' ').length === 5));
    const boardBox = await page.evaluate(() => {
      const r = document.getElementById('board').getBoundingClientRect();
      return { w: r.width, h: r.height, top: r.top, bottom: r.bottom, vh: innerHeight, vw: innerWidth };
    });
    ok('牌阵近似正方形', Math.abs(boardBox.w - boardBox.h) < 3, JSON.stringify(boardBox));
    ok('牌阵在屏幕内', boardBox.top >= 0 && boardBox.bottom <= boardBox.vh + 1);
    ok('控制栏在屏幕内', await page.evaluate(() => {
      const r = document.getElementById('actionbar').getBoundingClientRect();
      return r.bottom <= innerHeight + 1;
    }));
    const priv = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('#board .cell:not(.is-up) .front'))
        .every(f => !f.querySelector('.c-emoji').textContent && !f.querySelector('.c-name').textContent);
    });
    ok('未翻牌不渲染正面（隐私）', priv);
    await shot(page, 'wp-game-start');

    /* ---------- 2. 手牌遮挡 / 玩家信息 / 音效 / 继续按钮 ---------- */
    await page.click('.pc[data-pi="0"]');
    await page.waitForTimeout(200);
    ok('玩家信息弹层', (await page.textContent('#modalRoot')).indexOf('分') >= 0);
    if (await page.$('#piClose')) await page.click('#piClose');
    await page.waitForTimeout(140);

    await page.click('#btnSound2');
    await page.waitForTimeout(120);
    ok('音效可静音', (await page.textContent('#btnSound2')) === '🔇');
    await page.click('#btnSound2');
    await page.waitForTimeout(120);
    ok('音效可恢复', (await page.textContent('#btnSound2')) === '🔊');

    await page.click('[data-action="hand"]');
    await page.waitForTimeout(200);
    ok('手牌遮挡页出现', !!(await page.$('#secOpen')));
    await shot(page, 'wp-secret-cover');
    await page.click('#secOpen');
    await page.waitForTimeout(180);
    ok('手牌内容打开', (await page.textContent('#modalRoot')).indexOf('手牌') >= 0);
    await shot(page, 'wp-hand');
    if (await page.$('#secClose3')) await page.click('#secClose3');
    await page.waitForTimeout(150);

    const before = await page.evaluate(() => document.querySelectorAll('#board .cell.is-up').length);
    await page.click('#btnHome');
    await page.waitForTimeout(150);
    ok('回首页后出现继续', await page.evaluate(() => !document.getElementById('btnContinue').classList.contains('hidden')));
    await page.waitForTimeout(550);
    await shot(page, 'wp-landing-continue');
    await page.click('#btnContinue');
    await page.waitForTimeout(350);
    const after = await page.evaluate(() => document.querySelectorAll('#board .cell.is-up').length);
    ok('继续对局恢复牌面', before === after, before + ' vs ' + after);

    /* ---------- 3. 自动冒烟：真实点完一局 ---------- */
    let steps = 0;
    const seen = new Set();
    while (steps < 260) {
      const over = !(await page.evaluate(() => document.getElementById('screen-over').classList.contains('hidden')));
      if (over) break;
      const act = await playOneMove(page);
      if (act === 'stuck' || act === 'stuck-pick') {
        ok('自动对局未卡死', false, 'step ' + steps + ' / ' + act);
        break;
      }
      seen.add(act);
      steps++;
      await page.waitForTimeout(60);
    }

    const endPhase = await page.evaluate(() => {
      const overEl = document.getElementById('screen-over');
      const actEl = document.getElementById('actionbar');
      return {
        over: !overEl.classList.contains('hidden'),
        action: actEl ? actEl.textContent.trim().slice(0, 30) : '',
        log: (document.getElementById('logstrip') || {}).textContent || ''
      };
    });
    ok('自动对局有推进', steps > 0);
    if (endPhase.over) {
      ok('结算标题非空', await page.evaluate(() => document.getElementById('overTitle').textContent.trim().length > 0));
      ok('结算行存在', (await page.$$('#overRows .orow')).length >= 2);
      await shot(page, 'wp-over');
    } else {
      await shot(page, 'wp-game-end-action');
    }
    console.log('      · 冒烟步数 ' + steps + '，动作：' + Array.from(seen).join(', '));

    /* ---------- 4. 确定性场景：购买 / 二选一 ---------- */
    let st = resetTurn(baseState(11), 0);
    st.phase = 'buy';
    st.players[0].character = 'elder';
    st.players[0].points = 5;
    st.players[0].items = [];
    await injectState(page, st);
    ok('长老购买按钮可用', !!(await page.$('#actionbar [data-action="buy"]:not([disabled])')));
    await page.click('#actionbar [data-action="buy"]');
    await page.waitForTimeout(320);
    ok('长老二选一有隐私遮挡', !!(await page.$('#secOpen')));
    await page.click('#secOpen');
    await page.waitForTimeout(200);
    ok('长老私密抽 2 张', (await page.$$('.gift-card')).length === 2);
    await shot(page, 'wp-gift');
    await page.click('.gift-card');
    await page.waitForTimeout(380);
    st = await readState(page);
    ok('购买扣 5 分', st.players[0].points === 0, String(st.players[0].points));
    ok('二选一留下 1 张', st.players[0].items.length === 1);
    ok('购买后正常轮转', st.turn === 1, String(st.turn));

    /* ---------- 4b. 普通购买：立即展示买到的道具 ---------- */
    st = resetTurn(baseState(14), 0);
    st.phase = 'buy';
    st.players[0].character = 'scholar';
    st.players[0].points = 8;
    st.players[0].items = [];
    await injectState(page, st);
    await page.click('#actionbar [data-action="buy"]');
    await page.waitForTimeout(320);
    ok('购买后先遮挡查看道具', !!(await page.$('#secOpen')));
    await page.click('#secOpen');
    await page.waitForTimeout(200);
    ok('展示刚买到的道具名', (((await page.textContent('.bought-name')) || '').trim()).length > 0);
    ok('展示买到的道具效果', (((await page.textContent('.bought-text')) || '').trim()).length > 0);
    await shot(page, 'wp-buy-reveal');
    if (await page.$('#secClose3')) await page.click('#secClose3');
    await page.waitForTimeout(300);
    ok('收起后轮到下一位', (await readState(page)).turn === 1);

    /* ---------- 4c. 魔法草药：抽到后私密查看 ---------- */
    st = resetTurn(baseState(15), 0);
    st.players[0].items = [];
    st.grid[0] = cardOf('herb');
    await injectState(page, st);
    await page.click('#board .cell[data-i="0"]');
    await page.waitForTimeout(160);
    await page.click('#board .cell[data-i="0"]');
    await page.waitForTimeout(400);
    ok('翻到魔法草药先遮挡查看', !!(await page.$('#secOpen')));
    await page.click('#secOpen');
    await page.waitForTimeout(200);
    ok('草药展示抽到的道具名', (((await page.textContent('.bought-name')) || '').trim()).length > 0);
    ok('草药展示道具效果', (((await page.textContent('.bought-text')) || '').trim()).length > 0);
    await shot(page, 'wp-herb-reveal');
    if (await page.$('#secClose3')) await page.click('#secClose3');
    await page.waitForTimeout(200);
    st = await readState(page);
    ok('草药收起后停留购买阶段', st.phase === 'buy' && st.players[0].items.length === 1);

    /* ---------- 5. 确定性场景：窥视道具 3 张 ---------- */
    st = resetTurn(baseState(12), 0);
    st.players[0].items = ['peek'];
    await injectState(page, st);
    ok('窥视道具可用', await openHandAndUse(page, 'peek'));
    ok('窥视进入选牌', !!(await page.$('[data-action="undoPick"]')));
    const peekCells = [];
    for (let i = 0; i < 3; i++) {
      const c = await page.$('#board .cell.pickable');
      if (c) {
        peekCells.push(parseInt(await c.getAttribute('data-i'), 10));
        await c.click();
        await page.waitForTimeout(170);
        if (i < 2) {
          const nums = await page.$$eval('#board .cell[data-pick]', els => els.map(e => e.dataset.pick));
          ok('选牌显示序号', nums.length === i + 1, nums.join(','));
          if (i === 1) await shot(page, 'wp-peek-pick');
        }
      }
    }
    ok('窥视结果先遮挡', !!(await page.$('#secOpen')));
    await page.click('#secOpen');
    await page.waitForTimeout(200);
    ok('窥视显示 3 张', (await page.$$('.peek-card')).length === 3);
    const peekPos = await page.$$eval('.pk-pos', els => els.map(e => e.textContent.replace(/\s+/g, '')));
    ok('窥视标注每张所在行列', peekPos.length === 3 && peekCells.every(function (cell, idx) {
      return peekPos[idx].indexOf((Math.floor(cell / 5) + 1) + '行' + (cell % 5 + 1) + '列') >= 0;
    }), peekPos.join(' | '));
    const peekEffects = await page.$$eval('.pk-effect', els => els.map(e => e.textContent.trim()));
    ok('窥视解释牌面作用', peekEffects.length === 3 && peekEffects.every(Boolean), peekEffects.join(' | '));
    await shot(page, 'wp-peek');
    if (await page.$('#secClose3')) await page.click('#secClose3');
    await page.waitForTimeout(140);
    st = await readState(page);
    ok('窥视结算后回到翻牌', st.phase === 'playing' && st.pending === null && st.actionUsed === true);

    /* ---------- 6. 确定性场景：移形换影 / 力量药剂 ---------- */
    st = resetTurn(baseState(13), 0);
    st.players[0].items = ['swap'];
    const k0 = st.grid[0].key;
    const k1 = st.grid[1].key;
    await injectState(page, st);
    ok('换位道具可用', await openHandAndUse(page, 'swap'));
    for (let i = 0; i < 2; i++) {
      const c = await page.$('#board .cell.pickable');
      if (c) { await c.click(); await page.waitForTimeout(180); }
    }
    await page.waitForTimeout(300);
    st = await readState(page);
    ok('两张暗牌确实换位', st.grid[0].key === k1 && st.grid[1].key === k0, st.grid[0].key + '/' + st.grid[1].key);

    st = resetTurn(baseState(14), 0);
    st.players[0].items = ['strength'];
    st.players[1].points = 3;
    st.grid[0] = cardOf('apple');
    await injectState(page, st);
    ok('力量药剂可用', await openHandAndUse(page, 'strength'));
    ok('力量药剂选目标', !!(await page.$('#modalRoot .target')));
    await page.click('#modalRoot .target');
    await page.waitForTimeout(300);
    ok('替目标进入选牌', !!(await page.$('[data-action="undoPick"]')));
    const forceCell = await page.$('#board .cell.pickable');
    if (forceCell) await forceCell.click();
    await page.waitForTimeout(420);
    st = await readState(page);
    ok('得分归目标', st.players[1].points === 4, String(st.players[1].points));
    ok('用者回合结束轮到目标', st.turn === 1 && st.acting === 1);

    /* ---------- 7. 确定性场景：魔术师窥视 ---------- */
    st = resetTurn(baseState(15), 0);
    st.players[0].character = 'magician';
    st.players[0].points = 3;
    st.players[0].items = ['midas'];
    await injectState(page, st);
    ok('魔术师点石成金可用', await openHandAndUse(page, 'midas'));
    ok('用道具后才出现窥视按钮', !!(await page.$('#actionbar [data-action="magicianPeek"]:not([disabled])')));
    await page.click('#actionbar [data-action="magicianPeek"]');
    await page.waitForTimeout(200);
    const magicCell = await page.$('#board .cell.pickable');
    if (magicCell) await magicCell.click();
    await page.waitForTimeout(320);
    if (await page.$('#secOpen')) { await page.click('#secOpen'); await page.waitForTimeout(160); }
    ok('魔术师窥视 1 张', (await page.$$('.peek-card')).length === 1);
    ok('魔术师窥视标注行列', (await page.$$('.pk-pos')).length === 1);
    if (await page.$('#secClose3')) await page.click('#secClose3');
    await page.waitForTimeout(140);
    st = await readState(page);
    ok('窥视次数用掉即止', st.magicianCharges === 0);
    ok('点石成金 +7', st.players[0].points === 10, String(st.players[0].points));

    /* ---------- 8. 确定性场景：解毒剂 ---------- */
    st = resetTurn(baseState(16), 0);
    st.players[0].items = ['antidote'];
    st.grid[0] = cardOf('poison');
    st = WP.flip(st, 0, 0);
    ok('构造出解毒剂阶段', st.phase === 'antidote');
    await injectState(page, st);
    ok('解毒剂阶段按钮齐全', !!(await page.$('[data-action="useAntidote"]')) && !!(await page.$('[data-action="declineAntidote"]')));
    await shot(page, 'wp-antidote');
    await page.click('[data-action="useAntidote"]');
    await page.waitForTimeout(480);
    st = await readState(page);
    ok('解毒剂免死', st.players[0].alive === true && st.phase !== 'over');
    ok('毒牌盖回重洗', st.grid[0].faceUp === false);
    ok('解毒剂离手并轮转', st.players[0].items.length === 0 && st.turn === 1);
    if (await page.$('#turnGo')) { await page.click('#turnGo'); await page.waitForTimeout(160); }
    await shot(page, 'wp-antidote-done');

    /* ---------- 8b. 终局：停在牌桌，点击「查看结算」才跳转 ---------- */
    st = resetTurn(baseState(16), 0);
    st.players[2].alive = false;
    st.grid[0] = cardOf('poison');
    await injectState(page, st);
    await page.click('#board .cell[data-i="0"]');
    await page.waitForTimeout(160);
    await page.click('#board .cell[data-i="0"]');
    await page.waitForTimeout(1500);
    st = await readState(page);
    ok('毒药终局后状态为 over', st.phase === 'over');
    ok('终局不自动进入结算页', !(await visible(page, '#screen-over')));
    ok('底部出现查看结算按钮', !!(await page.$('[data-action="viewOver"]')));
    await shot(page, 'wp-over-pending');
    await page.click('[data-action="viewOver"]');
    await page.waitForTimeout(300);
    ok('点击后进入结算页', await visible(page, '#screen-over'));

    /* ---------- 9. 回合轮转弹窗：倒计时 / 自动关闭 / 手动关闭 ---------- */
    st = resetTurn(baseState(18), 0);
    st.phase = 'buy';
    st.players[0].points = 3;
    await injectState(page, st);
    await page.click('#actionbar [data-action="skipBuy"]');
    await page.waitForTimeout(420);
    ok('回合轮转弹窗出现', !!(await page.$('#turnGo')));
    const turnLabel = (await page.textContent('#turnGo')) || '';
    ok('按钮展示 3 秒倒计时', /3s/.test(turnLabel), turnLabel);
    ok('弹窗提示下一位玩家', ((await page.textContent('.turn-main h3')) || '').indexOf('阿乙') >= 0);
    await shot(page, 'wp-turn');
    await page.waitForTimeout(3200);
    ok('弹窗 3 秒后自动关闭', !(await page.$('#modalRoot .modal-backdrop')));

    st = resetTurn(baseState(19), 0);
    st.phase = 'buy';
    st.players[0].points = 3;
    await injectState(page, st);
    await page.click('#actionbar [data-action="skipBuy"]');
    await page.waitForTimeout(300);
    ok('轮转弹窗可再次出现', !!(await page.$('#turnGo')));
    await page.click('#turnGo');
    await page.waitForTimeout(180);
    ok('弹窗可手动关闭', !(await page.$('#modalRoot .modal-backdrop')));
    st = await readState(page);
    ok('关闭弹窗后轮到下一位', st.turn === 1, String(st.turn));

    ok('无 JS 报错', page.__errs.length === 0, page.__errs.join(' | '));

    /* ---------- 10. 结算 → 再来一局 ---------- */
    st = resetTurn(baseState(17), 0);
    st.phase = 'over';
    st.result = {
      mode: 'score',
      winners: [0],
      rows: [
        { pi: 0, points: 10, items: 0, bonus: 0, total: 10 },
        { pi: 1, points: 5, items: 0, bonus: 0, total: 5 },
        { pi: 2, points: 2, items: 1, bonus: 4, total: 6 }
      ]
    };
    await injectState(page, st);
    ok('结算页恢复', await visible(page, '#screen-over'));
    await page.click('#btnAgain');
    await page.waitForTimeout(520);
    ok('重开展示本局配置', !!(await page.$('#startGo')));
    await page.click('#startGo');
    await page.waitForTimeout(180);
    ok('再来一局回到牌桌', await visible(page, '#screen-game'));
    ok('重开仍 25 格', (await page.$$('#board .cell')).length === 25);
    ok('重开后无翻面', (await page.$$('#board .cell.is-up')).length === 0);
    await shot(page, 'wp-rematch');

    /* ---------- 5. 320×568 小屏 · 4 人 ---------- */
    const small = await open(browser, base, 320, 568);
    ok('小屏开局配置出现', await startGame(small, 4, { keepBrief: true }));
    const sfit = await small.evaluate(() => {
      const s = document.querySelector('.start-sheet').getBoundingClientRect();
      const b = document.getElementById('startGo').getBoundingClientRect();
      return { top: s.top, bottom: s.bottom, btnBottom: b.bottom, vh: innerHeight };
    });
    ok('小屏配置按钮在屏内', sfit.top >= 0 && sfit.btnBottom <= sfit.vh + 1, JSON.stringify(sfit));
    await shot(small, 'wp-start-brief-small');
    await small.click('#startGo');
    await small.waitForTimeout(180);
    ok('小屏 4 人 HUD 不溢出', await small.evaluate(() => {
      const r = document.getElementById('hud').getBoundingClientRect();
      return r.right <= innerWidth + 1 && r.width > 0;
    }));
    ok('小屏牌阵 25 格', (await small.$$('#board .cell')).length === 25);
    const fit = await small.evaluate(() => {
      const b = document.getElementById('board').getBoundingClientRect();
      const a = document.getElementById('actionbar').getBoundingClientRect();
      return { bw: b.width, bh: b.height, left: b.left, right: b.right, abBottom: a.bottom, vw: innerWidth, vh: innerHeight };
    });
    ok('小屏牌阵不出界', fit.left >= 0 && fit.right <= fit.vw + 1 && fit.abBottom <= fit.vh + 1, JSON.stringify(fit));
    ok('小屏牌阵够大（≥200px）', fit.bw >= 200, String(fit.bw));
    await shot(small, 'wp-small-game');
    ok('小屏无 JS 报错', small.__errs.length === 0, small.__errs.join(' | '));

    /* ---------- 6. 桌面宽屏 ---------- */
    const desk = await open(browser, base, 1024, 768);
    await startGame(desk, 3);
    const dfit = await desk.evaluate(() => {
      const b = document.getElementById('board').getBoundingClientRect();
      const h = document.getElementById('hud').getBoundingClientRect();
      const a = document.getElementById('actionbar').getBoundingClientRect();
      return { bw: b.width, left: b.left, right: b.right, hudW: h.width, abBottom: a.bottom, vw: innerWidth, vh: innerHeight };
    });
    ok('桌面牌阵居中不出界', dfit.left >= 0 && dfit.right <= dfit.vw && dfit.abBottom <= dfit.vh + 1, JSON.stringify(dfit));
    ok('桌面 HUD 有最大宽度', dfit.hudW <= 650, String(dfit.hudW));
    await shot(desk, 'wp-desktop-game');
    ok('桌面无 JS 报错', desk.__errs.length === 0, desk.__errs.join(' | '));

    /* ---------- 7. 根目录入口 ---------- */
    await page.goto(base + '/index.html');
    await page.waitForTimeout(400);
    ok('首页入口存在', (await page.textContent('body')).indexOf('女巫的毒药') >= 0);
    const entry = await page.evaluate(() => {
      const a = Array.from(document.querySelectorAll('a')).filter(x => (x.getAttribute('href') || '').indexOf('witch-poison') >= 0)[0];
      return a ? a.getAttribute('href') : '';
    });
    ok('入口链接正确', entry.indexOf('witch-poison/index.html') >= 0, entry);
    await shot(page, 'wp-portal');

  } finally {
    await browser.close();
    server.close();
  }

  console.log('\n通过 ' + pass + ' / ' + (pass + fail));
  if (fail) { console.log('失败：\n- ' + fails.join('\n- ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
