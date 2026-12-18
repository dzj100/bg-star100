'use strict';
/* 《方鸟》render.js 冒烟测试：临时静态服务器（仓库根，供 ../track.js）+ Playwright
   运行：node cubirds/test-e2e.js
   截图输出：os.tmpdir()/cubirds-shots */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(os.tmpdir(), 'cubirds-shots');
const PAGE = '/cubirds/index.html';

let failures = 0;
function ok(cond, label) {
  if (cond) console.log('  PASS  ' + label);
  else { failures += 1; console.log('  FAIL  ' + label); }
}
function section(name) { console.log('\n== ' + name + ' =='); }

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath;
      try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); }
      catch (e) { res.statusCode = 400; res.end('bad request'); return; }
      if (urlPath === '/') urlPath = '/index.html';
      if (urlPath === '/favicon.ico') { res.statusCode = 204; res.end(); return; }
      const file = path.join(ROOT, urlPath);
      if (!file.startsWith(ROOT)) { res.statusCode = 403; res.end('forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.statusCode = 404; res.end('not found'); return; }
        res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

/* 第三方埋点（track.js → Supabase）离线失败不计入页面错误 */
function isThirdParty(url) {
  return url.indexOf('supabase.co') >= 0 || url.indexOf('favicon') >= 0;
}

async function makePage(context, errors) {
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => errors.push('pageerror: ' + (err && err.message)));
  page.on('requestfailed', (req) => {
    if (isThirdParty(req.url())) return;
    errors.push('requestfailed: ' + req.url() + ' ' + (req.failure() && req.failure().errorText));
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !isThirdParty(res.url())) {
      errors.push('http ' + res.status() + ': ' + res.url());
    }
  });
  return page;
}

function state(page) {
  return page.evaluate(() => {
    const d = window.__CUBIRDS_DEBUG__;
    return d && d.getState ? d.getState() : null;
  });
}

async function waitForState(page, fn, timeout) {
  const started = Date.now();
  const ms = timeout || 15000;
  while (Date.now() - started < ms) {
    const st = await state(page);
    if (st && fn(st)) return st;
    await page.waitForTimeout(50);
  }
  return null;
}

function legalActions(page) {
  return page.evaluate(() => {
    const d = window.__CUBIRDS_DEBUG__;
    return d && d.legalActions ? d.legalActions() : [];
  });
}

function play(page, action) {
  return page.evaluate((a) => {
    window.__CUBIRDS_DEBUG__.play(a);
    return window.__CUBIRDS_DEBUG__.getState().rev;
  }, action);
}

function screenName(page) {
  return page.evaluate(() => window.__CUBIRDS_DEBUG__.screen());
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name) });
}

/* 阶段内选一个“推进型”动作（优先结算鸟群/抽牌，避免空结束回合） */
function pickAction(acts) {
  const order = ['COMPLETE_FLOCK', 'DRAW_TWO', 'PLAY_SPECIES', 'REFILL', 'SKIP_DRAW', 'END_TURN'];
  for (const t of order) {
    const a = acts.find((x) => x.type === t);
    if (a) return a;
  }
  return acts[0];
}

async function finishHumanTurn(page) {
  let acted = 0;
  for (let i = 0; i < 60; i++) {
    const st = await state(page);
    if (!st || st.phase === 'over' || st.cur !== 0) break;
    const acts = await legalActions(page);
    if (!acts.length) break;
    const a = pickAction(acts);
    await play(page, a);
    acted += 1;
    if (a.type === 'END_TURN') break;
    await page.waitForTimeout(30);
  }
  return acted;
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();

  try {
    /* ---------- 1. 5 人自动开局：3D 渲染 + 出牌 + AI 回合 ---------- */
    section('5 人开局 / 3D 渲染 / 出牌 / AI 回合');
    {
      const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
      const errors = [];
      const page = await makePage(context, errors);

      await page.goto(base + PAGE + '?autostart=1&players=5&seed=20261210&fast=1', { waitUntil: 'load' });
      const boot = await waitForState(page, (s) => s.phase === 'play', 20000);
      ok(!!boot, '自动开局进入 play 阶段');
      ok((await screenName(page)) === 'game', '已切到对局屏');
      ok(!!boot && boot.players.length === 5, '5 个座位');
      ok(!!boot && boot.rows.length === 4 && boot.rows.every((r) => r.length === 3), '4 行各 3 张');
      ok(!!boot && boot.players[0].hand.length === 8 && boot.players[0].collection.length === 1, '手牌 8 / 收藏 1');

      const canvas = await page.evaluate(() => {
        const c = document.querySelector('#stage canvas');
        return c ? { w: c.width, h: c.height } : null;
      });
      ok(!!canvas && canvas.w > 0 && canvas.h > 0, 'WebGL canvas 已创建并定尺寸 ' + JSON.stringify(canvas));

      const hud = await page.evaluate(() => ({
        round: document.getElementById('hud-round').textContent,
        draw: document.getElementById('hud-draw').textContent,
        seats: document.querySelectorAll('#seats .seat').length,
        banner: document.getElementById('turn-banner').textContent
      }));
      ok(hud.seats === 5, 'HUD 座位数 = 5');
      ok(hud.round === '1' && Number(hud.draw) > 0, 'HUD 轮次/牌库有值');
      ok(hud.banner.length > 0, '回合条有文案：' + hud.banner);

      const landView = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view());
      ok(!!landView && landView.portrait === false, '横屏取景 portrait=false');
      await page.mouse.move(480, 320);
      await page.mouse.wheel(0, -400);
      await page.waitForTimeout(120);
      const wheelZoom = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view().zoom);
      ok(wheelZoom > 1.1, '滚轮放大生效 zoom=' + wheelZoom.toFixed(2));

      const t0 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view().target);
      const revDrag = await page.evaluate(() => window.__CUBIRDS_DEBUG__.getState().rev);
      await page.mouse.move(480, 320);
      await page.mouse.down();
      await page.mouse.move(560, 350, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(100);
      const t1 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view().target);
      ok(Math.hypot(t1.x - t0.x, t1.z - t0.z) > 0.05, '鼠标拖拽平移生效');
      ok((await page.evaluate(() => window.__CUBIRDS_DEBUG__.getState().rev)) === revDrag, '拖拽不触发出牌');

      await page.click('#btn-fit');
      await page.waitForTimeout(80);
      const fitView = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view());
      ok(Math.abs(fitView.zoom - 1) < 0.01 && Math.abs(fitView.target.z - 0.95) < 0.02, '复位按钮回到全桌');

      await page.waitForTimeout(700); /* 等首批飞牌/补间走完 */
      await shot(page, '1-table-5p.png');

      /* 真实指针路径：点手牌 → 点高亮位 */
      const before = await state(page);
      const pts = await page.evaluate(() => window.__CUBIRDS_DEBUG__.points());
      ok(!!pts && !!pts.hand, '能取到手牌屏幕坐标');
      await page.mouse.click(pts.hand.x, pts.hand.y);
      await page.waitForTimeout(160);
      const pts2 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.points());
      ok(!!pts2 && !!pts2.slot, '点手牌后出现放置高亮');
      const hint = (await page.textContent('#actionbar')) || '';
      ok(hint.indexOf('已选') >= 0, '操作条提示已选：' + hint.trim());
      if (pts2 && pts2.slot) {
        await page.mouse.click(pts2.slot.x, pts2.slot.y);
        await page.waitForTimeout(250);
        const after = await state(page);
        ok(after.rev > before.rev, '点高亮位完成出牌（rev 递增）');
      }
      await shot(page, '2-after-play.png');

      const acted = await finishHumanTurn(page);
      ok(acted > 0, '完成人类回合（' + acted + ' 个动作）');

      const back = await waitForState(page, (s) => s.cur === 0 || s.phase === 'over', 20000);
      ok(!!back, 'AI 回合执行完毕后交回人类');

      /* 菜单 + 规则覆盖层 */
      await page.click('#btn-menu');
      await page.waitForSelector('#menu:not(.hidden)');
      await shot(page, '3-menu.png');
      await page.click('#btn-rules-menu');
      await page.waitForSelector('#rules:not(.hidden)');
      ok(await page.locator('.rules-body p').count() >= 6, '规则文案完整');
      await page.click('#btn-rules-close');
      await page.waitForSelector('#rules.hidden', { state: 'attached' });
      ok(await page.locator('#menu:not(.hidden)').count() === 1, '关闭规则回到菜单');
      await page.click('#btn-resume');
      await page.waitForSelector('#menu.hidden', { state: 'attached' });
      ok(await page.locator('#menu.hidden').count() === 1, '菜单可打开并返回对局');

      ok(errors.length === 0, '零页面错误' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
      await context.close();
    }

    /* ---------- 2. 2 人全自动至结算 ---------- */
    section('2 人对局全自动至结算');
    {
      const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
      const errors = [];
      const page = await makePage(context, errors);

      await page.goto(base + PAGE + '?autostart=1&players=2&seed=777&fast=1', { waitUntil: 'load' });
      const boot = await waitForState(page, (s) => s.phase === 'play', 20000);
      ok(!!boot && boot.players.length === 2, '2 人开局');

      let st = boot;
      let steps = 0;
      let flockUiDone = false;
      let sawFinal = false;
      for (; steps < 900; steps++) {
        st = await state(page);
        if (!st || st.phase === 'over') break;
        if (!sawFinal && st.finalAt != null) {
          const banner = await page.textContent('#turn-banner');
          if (banner.indexOf('终局轮') >= 0) {
            sawFinal = true;
            await shot(page, '3b-final-round.png');
          }
        }
        if (st.cur === 0) {
          const acts = await legalActions(page);
          if (!acts.length) break;
          if (!flockUiDone && acts.some((a) => a.type === 'COMPLETE_FLOCK')) {
            const col0 = st.players[0].collection.length;
            await page.click('#actionbar .act:has-text("完成鸟群")');
            await page.waitForSelector('#flock-chooser:not(.hidden)');
            await shot(page, '3-flock.png');
            const btn = page.locator('#flock-list .flock-btn:not([disabled])').first();
            ok(await btn.count() > 0, '鸟群选择器有可用项');
            await btn.click();
            await page.waitForTimeout(100);
            const st2 = await state(page);
            ok(!!st2 && st2.players[0].collection.length > col0, 'UI 选择鸟群后收藏增加');
            flockUiDone = true;
            continue;
          }
          await play(page, pickAction(acts));
        }
        await page.waitForTimeout(25);
      }
      ok(flockUiDone, '对局中出现并处理过鸟群选择器');

      /* 座位条收藏徽章顺序 = 鸟种固定顺序（与桌面收藏卡标一致） */
      const orders = await page.evaluate(() => {
        const St = window.__CUBIRDS_DEBUG__.getState();
        const seats = document.querySelectorAll('#seats .seat');
        return St.players.map((p, i) => {
          const cnt = {};
          p.collection.forEach(c => { cnt[c.s] = (cnt[c.s] || 0) + 1; });
          const expect = Object.keys(cnt).map(Number).sort((a, b) => a - b)
            .map(s => window.CuBirds.SPECIES[s].name + ' ×' + cnt[s]);
          const got = Array.from((seats[i] ? seats[i].querySelectorAll('.cb') : []))
            .map(el => el.title);
          return { expect: expect, got: got };
        });
      });
      ok(orders.every(o => JSON.stringify(o.expect) === JSON.stringify(o.got)),
        '座位条收藏顺序与桌面卡标一致');
      ok(!!st && st.phase === 'over', '对局在 ' + steps + ' 步内结束（' + (st && st.over && st.over.reason) + '）');
      ok(!!st && st.over && st.over.seats.length >= 1, '产生胜者：' + (st && st.over ? st.over.seats.join(',') : '-'));

      await page.waitForSelector('#result:not(.hidden)', { timeout: 10000 });
      const title = await page.textContent('#result-title');
      const sub = await page.textContent('#result-sub');
      ok(!!title && title.length > 0, '结算标题：' + title);
      ok(!!sub && sub.indexOf('轮') >= 0, '结算副标题：' + sub);
      const rows = await page.locator('#result-stats .stat-line').count();
      ok(rows === 2, '结算列出 2 位玩家');
      await shot(page, '4-result.png');

      /* 结算弹窗可关闭回桌查看，并可从菜单重新打开 */
      await page.click('#btn-result-close');
      await page.waitForTimeout(120);
      const closed = await page.evaluate(() => document.getElementById('result').classList.contains('hidden'));
      ok(closed, '结算弹窗可关闭查看终局桌面');
      await page.click('#btn-menu');
      await page.waitForSelector('#menu:not(.hidden)');
      ok(await page.locator('#btn-result').isVisible(), '菜单提供查看结算');
      ok(!(await page.locator('#btn-resume').isVisible()), '结束后菜单隐藏继续游戏');
      await page.click('#btn-result');
      await page.waitForSelector('#result:not(.hidden)');
      ok(await page.locator('#result-stats .stat-line').count() === 2, '结算可重新打开');
      await page.click('#btn-result-close');

      const stat = await page.evaluate(() => {
        const raw = localStorage.getItem('cubirds-stats-v1');
        try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
      });
      ok(!!stat, '战绩已写入 localStorage');

      ok(errors.length === 0, '零页面错误' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
      await context.close();
    }

    /* ---------- 3. 落地页 → 开始按钮（竖屏 + 手势缩放） ---------- */
    section('落地页开始对局');
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
      const errors = [];
      const page = await makePage(context, errors);

      await page.goto(base + PAGE + '?fast=1', { waitUntil: 'load' });
      await page.waitForSelector('#screen-landing:not(.hidden)');
      await shot(page, '5-landing.png');
      await page.click('#btn-start');
      const st = await waitForState(page, (s) => s.phase === 'play', 20000);
      ok(!!st, '点击开始进入对局');
      ok((await screenName(page)) === 'game', '手机竖屏也进入对局屏');
      await page.waitForTimeout(500);
      const mView = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view());
      ok(!!mView && mView.portrait === true, '竖屏取景 portrait=true');
      await shot(page, '6-mobile.png');

      /* 双指捏合放大：不应误触出牌 */
      const rev0 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.getState().rev);
      const cdp = await context.newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type: type, touchPoints: pts });
      await touch('touchStart', [{ x: 130, y: 520, id: 1 }, { x: 260, y: 520, id: 2 }]);
      await touch('touchMove', [{ x: 70, y: 520, id: 1 }, { x: 320, y: 520, id: 2 }]);
      await touch('touchEnd', []);
      await page.waitForTimeout(150);
      const pinchZoom = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view().zoom);
      const rev1 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.getState().rev);
      ok(pinchZoom > 1.3, '双指放大生效 zoom=' + pinchZoom.toFixed(2));
      ok(rev0 === rev1, '缩放手势不触发出牌');
      await shot(page, '6b-mobile-zoom.png');

      /* 单指拖拽平移：不应误触出牌 */
      const pt0 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view().target);
      await touch('touchStart', [{ x: 200, y: 520, id: 4 }]);
      await touch('touchMove', [{ x: 260, y: 560, id: 4 }]);
      await touch('touchEnd', []);
      await page.waitForTimeout(120);
      const pt1 = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view().target);
      ok(Math.hypot(pt1.x - pt0.x, pt1.z - pt0.z) > 0.05, '单指拖拽平移生效');
      ok((await page.evaluate(() => window.__CUBIRDS_DEBUG__.getState().rev)) === rev0, '拖拽不触发出牌');
      await shot(page, '6c-mobile-pan.png');

      /* 双击空白桌面复位 */
      const tap = async (x, y) => {
        await touch('touchStart', [{ x: x, y: y, id: 3 }]);
        await touch('touchEnd', []);
      };
      await tap(30, 600);
      await page.waitForTimeout(80);
      await tap(30, 600);
      await page.waitForTimeout(150);
      const resetView = await page.evaluate(() => window.__CUBIRDS_DEBUG__.view());
      ok(Math.abs(resetView.zoom - 1) < 0.01 && Math.abs(resetView.target.z - 1.2) < 0.02, '双击空白处回到全桌');

      ok(errors.length === 0, '零页面错误' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
      await context.close();
    }
    /* ---------- 4. 首页入口 ---------- */
    section('首页入口');
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const errors = [];
      const page = await makePage(context, errors);

      await page.goto(base + '/index.html', { waitUntil: 'load' });
      const card = page.locator('a.game-card[href="cubirds/index.html"]');
      ok(await card.count() === 1, '首页出现《方鸟》入口');
      ok(((await card.textContent()) || '').indexOf('方鸟') >= 0, '入口标题为方鸟');
      ok(((await card.textContent()) || '').indexOf('2~5人') >= 0, '入口人数标签 2~5人');
      await shot(page, '7-home.png');
      await card.click();
      await page.waitForURL('**/cubirds/index.html');
      await page.waitForSelector('#screen-landing:not(.hidden)');
      ok(true, '首页入口可跳转到《方鸟》开始页');
      ok(errors.length === 0, '零页面错误' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
      await context.close();
    }
    /* ---------- 5. file:// 双击打开（无服务器） ---------- */
    section('file:// 直接打开');
    {
      const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push('pageerror: ' + (e && e.message)));
      /* file:// 下埋点请求 Supabase 会被 CORS 拦截，静默忽略 */
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const t = m.text();
        if (/supabase|CORS|Failed to load resource|net::ERR/.test(t)) return;
        errs.push('console: ' + t);
      });

      const fileUrl = pathToFileURL(path.join(ROOT, 'cubirds', 'index.html')).href +
        '?fast=1&autostart=1&players=3&seed=42';
      await page.goto(fileUrl, { waitUntil: 'load' });
      const st = await waitForState(page, (s) => s.phase === 'play', 20000);
      ok(!!st && st.players.length === 3, 'file:// 下自动开局（3 人）');
      const canvas = await page.evaluate(() => {
        const c = document.querySelector('#stage canvas');
        return c ? { w: c.width, h: c.height } : null;
      });
      ok(!!canvas && canvas.w > 0 && canvas.h > 0, 'file:// 下 three.js 场景已创建');
      const acts = await legalActions(page);
      const a = acts.find((x) => x.type === 'PLAY_SPECIES');
      ok(!!a, 'file:// 下存在合法出牌');
      if (a) {
        await play(page, a);
        ok((await state(page)).rev > st.rev, 'file:// 下出牌生效');
      }
      await page.waitForTimeout(400);
      await shot(page, '8-file-protocol.png');
      ok(errs.length === 0, 'file:// 下无脚本错误' + (errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''));
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log('\n截图目录：' + SHOTS);
  if (failures) {
    console.log('FAIL ' + failures);
    process.exit(1);
  }
  console.log('PASS 全部通过');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
