/* 《出包魔法师》端到端走查。运行：node test-shot.js
   390×844 手机视口，本地静态服务器（避开 file:// 的 localStorage 限制），
   逐阶段截图到 shots/，收集 pageerror / console 报错。

   核心断言：
   1. 首页 / 规则 / 大厅 三屏能正常切换，规则列出 8 道法术。
   2. 圆桌：座位数 = N、他人手牌正面且张数对、自己手牌只露背面；
      所有座位芯片与宝石都待在舞台范围内；自己在最下方正中。
   3. 施法台按钮的「灰/亮」逐格等于引擎 AB.canDeclare；连击门槛生效；
      点按钮能真的推进引擎（used/手牌/状态同步）。
   4. 旁观 / 托管两种视角：等待条 vs 托管条，按钮可用性随控制权走。
   5. 结算页：清手胜 +3、秘密加成、下一轮重置；终局获胜行与领奖台。 */
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');

const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const SHOTS = path.join(DIR, 'shots');

let pass = 0, fail = 0;
const fails = [];
function ok(msg, cond) {
  if (cond) pass++;
  else { fail++; fails.push(msg); console.log('  ✗ ' + msg); }
}
const ONLY = process.env.AB_ONLY || '';
function section(t) {
  const go = !ONLY || t.indexOf(ONLY) >= 0;
  if (go) console.log('\n== ' + t + ' ==');
  return go;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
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
    server.listen(0, '127.0.0.1', function () {
      resolve({ server: server, port: server.address().port });
    });
  });
}

async function open(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => {
    const t = m.type();
    if (t === 'error' || t === 'warning') errs.push(t + ': ' + m.text());
  });
  await page.goto(base + '/abraca/index.html');
  await page.waitForFunction(() => {
    const l = document.getElementById('landing');
    const o = document.getElementById('init-loading-overlay');
    return l && getComputedStyle(l).display !== 'none' && o && getComputedStyle(o).display === 'none';
  }, null, { timeout: 8000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  page.__errs = errs;
  return page;
}

async function shot(page, name) {
  const file = path.join(SHOTS, name + '.png');
  for (let i = 0; i < 4; i++) {
    try { return await page.screenshot({ path: file }); }
    catch (e) { await page.waitForTimeout(250); }
  }
  try { return await page.screenshot({ path: path.join(SHOTS, name + '-b.png') }); }
  catch (e) { console.log('      · 截图 ' + name + ' 写不进去：' + e.message); }
}

/* 铺一局干净的 3 人局到舞台上（不联机，直接喂引擎） */
async function injectGame(page, opts) {
  opts = opts || {};
  await page.evaluate(function (o) {
    window.__onlineActive = true;
    const s = AB.newGame(o.names, o.seed);
    AG.mySeat = o.mySeat || 0;
    AG.isHost = o.isHost !== false;
    AG.S = s;
    window.__injected = s;
    ABR.showGame();
    ABR.render();
  }, { names: opts.names || ['阿星', '贝拉', '咔咔'], seed: opts.seed == null ? 42 : opts.seed, mySeat: opts.mySeat || 0, isHost: opts.isHost !== false });
  await page.waitForTimeout(120);
}

(async () => {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS);
  const { server, port } = await startServer();
  const base = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch();
  try {
    /* ---------- 1. 封面 / 规则 / 大厅 ---------- */
    if (section('封面 / 规则 / 大厅')) {
      const page = await open(browser, base);
      ok('停在首页', await page.evaluate(() => getComputedStyle(document.getElementById('landing')).display !== 'none'));
      ok('英文花体标题是 Abraca…What?', (await page.locator('.landing-title').textContent()).trim() === 'Abraca…What?');
      ok('CTA 写着「开始游戏」', (await page.locator('.cta').textContent()).indexOf('开始游戏') >= 0);
      ok('规则按钮在开始游戏下方', await page.locator('.cta-wrap .rule-btn').count() === 1);
      ok('中文副标是「出包魔法师」', (await page.locator('.landing-cn').textContent()).trim() === '出包魔法师');
      await shot(page, '00-landing');

      await page.click('.cta-wrap .rule-btn');
      await page.waitForTimeout(150);
      ok('规则弹层能打开', await page.locator('#modalOverlay.show').count() === 1);
      ok('规则列出 8 道法术', await page.locator('#modalContent .rule-row').count() === 8);
      const ruleTxt = await page.locator('#modalContent').textContent();
      ok('规则里有目标分 8 / 连击 / 存活秘密加成',
        ruleTxt.indexOf('先到 8 分') >= 0 && ruleTxt.indexOf('连击') >= 0 && ruleTxt.indexOf('秘密宝石 +1') >= 0);
      await shot(page, '00b-rules');
      await page.evaluate(() => closeModal());
      await page.waitForTimeout(120);
      ok('规则弹层能关闭', await page.locator('#modalOverlay.show').count() === 0);

      await page.evaluate(() => showOnlineLobby());
      await page.waitForTimeout(150);
      ok('大厅能打开', await page.locator('#online .lobby-card').count() === 1);
      ok('大厅有左对齐标题 + 返回按钮',
        (await page.locator('#online .setup-header h1').textContent()).indexOf('联机') >= 0 &&
        await page.locator('#online .setup-header .back-btn').count() === 1);
      ok('大厅有创建 / 加入两个按钮与 4 位房间号输入',
        (await page.locator('#online .lobby-btn').count()) >= 2 &&
        (await page.locator('#online').textContent()).indexOf('创建房间') >= 0 &&
        (await page.locator('#online').textContent()).indexOf('加入房间') >= 0 &&
        await page.locator('#joinCode').count() === 1);
      await shot(page, '01-lobby');
      await page.evaluate(() => onlineBackToLanding());
      await page.waitForTimeout(120);
      ok('大厅能退回首页', await page.locator('#landing').evaluate(e => getComputedStyle(e).display !== 'none'));
      ok('封面部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 2. 圆桌呈递（3 人） ---------- */
    if (section('圆桌呈递')) {
      const page = await open(browser, base);
      await injectGame(page);
      const v = await page.evaluate(() => ({
        ok: AB.validate(AG.S).ok,
        seats: document.querySelectorAll('#stage .seat').length,
        backs: document.querySelectorAll('#stage .my-back').length,
        minis: document.querySelectorAll('#stage .mini-hand').length,
        miniGems: [].map.call(document.querySelectorAll('#stage .mini-hand'), n => n.querySelectorAll('.gem').length),
        myGems: document.querySelectorAll('#stage .my-hand .gem, #stage .seat.me .mini-hand').length,
        spells: document.querySelectorAll('#palette .spell-btn').length,
        draw: document.querySelector('#stage .pile-draw b').textContent,
        secret: document.querySelector('#stage .pile-secret b').textContent,
        used: document.querySelector('#stage .pile-used b').textContent,
        badge: document.querySelector('#stage .round-badge').textContent,
        label: document.querySelector('#stage .my-hand-label').textContent,
        exitShown: getComputedStyle(document.getElementById('exitBtn')).display !== 'none',
        piles: { draw: AG.S.leftCards.length, secret: AG.S.secretCards.length, used: AG.S.usedCards.length },
        pilePos: (function () {
          const st = document.getElementById('stage').getBoundingClientRect();
          const k = st.width / 360;
          return ['.pile-draw', '.pile-secret', '.pile-used'].map(function (sel) {
            const r = document.querySelector('#stage ' + sel).getBoundingClientRect();
            return { x: +((r.left + r.width / 2 - st.left) / k).toFixed(1), y: +((r.top + r.height / 2 - st.top) / k).toFixed(1) };
          });
        })(),
      }));
      ok('初始状态通过 36 张牌不变量', v.ok);
      ok('圆桌 3 个座位', v.seats === 3);
      ok('自己手牌只露 5 张背面（不成正面宝石）', v.backs === 5 && v.myGems === 0);
      ok('两个对手各露 5 张正面宝石（' + v.minis + ' 家：' + v.miniGems.join('/') + '）',
        v.minis === 2 && v.miniGems.length === 2 && v.miniGems.every(n => n === 5));
      ok('施法台 8 个法术按钮', v.spells === 8);
      ok('台面牌堆计数 = 引擎（摸 ' + v.draw + ' 宝 ' + v.secret + ' 弃 ' + v.used + '）',
        +v.draw === v.piles.draw && +v.secret === v.piles.secret && +v.used === v.piles.used);
      ok('牌堆摆位正确（摸 ' + v.pilePos[0].x + ',' + v.pilePos[0].y + ' · 宝 ' + v.pilePos[1].x + ',' + v.pilePos[1].y +
        ' · 弃 ' + v.pilePos[2].x + ',' + v.pilePos[2].y + '）',
        Math.abs(v.pilePos[0].x - 124) <= 3 && Math.abs(v.pilePos[0].y - 304) <= 6 &&
        Math.abs(v.pilePos[1].x - 236) <= 3 && Math.abs(v.pilePos[1].y - 304) <= 6 &&
        Math.abs(v.pilePos[2].x - 180) <= 3 && Math.abs(v.pilePos[2].y - 348) <= 6);
      ok('轮次徽章「第 1 轮」', v.badge.trim() === '第 1 轮');
      ok('自己手牌旁写着「你看不见」', v.label.indexOf('你看不见') >= 0);
      ok('联机中显示退出按钮', v.exitShown);

      /* 舞台几何：座位中心压在桌沿上（允许芯片略微出舞台）、自己在下方正中 */
      const g = await page.evaluate(() => {
        const st = document.getElementById('stage').getBoundingClientRect();
        const wr = document.getElementById('stageWrap').getBoundingClientRect();
        const k = st.width / 360;
        const bad = { seat: [], gem: [], back: [] };
        function insideWrap(r) {
          return r.left >= wr.left - 0.6 && r.right <= wr.right + 0.6 &&
            r.top >= wr.top - 0.6 && r.bottom <= wr.bottom + 0.6;
        }
        document.querySelectorAll('#stage .seat .seat-chip').forEach(function (n, i) {
          if (!insideWrap(n.getBoundingClientRect())) bad.seat.push(i);
        });
        document.querySelectorAll('#stage .gem').forEach(function (n, i) {
          if (!insideWrap(n.getBoundingClientRect())) bad.gem.push(i);
        });
        document.querySelectorAll('#stage .my-back').forEach(function (n, i) {
          if (!insideWrap(n.getBoundingClientRect())) bad.back.push(i);
        });
        const rim = [];
        document.querySelectorAll('#stage .seat').forEach(function (n) {
          const r = n.getBoundingClientRect();
          const x = (r.left + r.width / 2 - st.left) / k;
          const y = (r.top + r.height / 2 - st.top) / k;
          rim.push(+Math.sqrt(Math.pow((x - 180) / 162, 2) + Math.pow((y - 302) / 182, 2)).toFixed(3));
        });
        const me = document.querySelector('#stage .seat.me .seat-chip').getBoundingClientRect();
        const wx = (me.left + me.width / 2 - st.left) / k;
        const wy = (me.top + me.height / 2 - st.top) / k;
        const fs = function (sel) { return parseFloat(getComputedStyle(document.querySelector(sel)).fontSize); };
        return {
          bad: bad, rim: rim, wx: wx, wy: wy, k: k,
          fonts: {
            name: fs('#stage .seat .nm'), score: fs('#stage .seat .sc'),
            pile: fs('#stage .pile .p-lbl'), badge: fs('#stage .round-badge'),
            gem: fs('#stage .gem .gv'), label: fs('#stage .my-hand-label')
          },
          avSvg: document.querySelectorAll('#stage .seat .av svg').length,
          backSvg: document.querySelectorAll('#stage .my-back svg.back-sigil').length,
          motes: !!document.querySelector('#stage canvas#motes')
        };
      });
      ok('座位芯片都在可视区（压在桌沿上，允许略出舞台）', g.bad.seat.length === 0);
      g.bad.seat.slice(0, 6).forEach(x => console.log('      · 越界座位 ' + x));
      ok('所有宝石都在可视区', g.bad.gem.length === 0);
      ok('自己的背面手牌都在可视区', g.bad.back.length === 0);
      ok('玩家信息都铺在桌沿上（半径 ' + g.rim.join(' / ') + '）',
        g.rim.length === 3 && g.rim.every(rr => rr > 0.93 && rr < 1.02));
      ok('桌面字号全部 ≥ 10px',
        Object.keys(g.fonts).every(k => g.fonts[k] >= 10) &&
        g.fonts.pile >= 10 && g.fonts.badge >= 10);
      ok('对手信息屏显 ≥ 16px（名 ' + (g.fonts.name * g.k).toFixed(1) + ' · 分 ' +
        (g.fonts.score * g.k).toFixed(1) + ' · 牌面 ' + (g.fonts.gem * g.k).toFixed(1) + '）',
        g.fonts.name * g.k >= 15.9 && g.fonts.score * g.k >= 15.9 && g.fonts.gem * g.k >= 15.9);
      ok('头像为自绘 SVG 徽记、牌背为自绘符印、环境粒子画布就位',
        g.avSvg === 3 && g.backSvg === 5 && g.motes);
      ok('自己在舞台下方正中（世界坐标 ' + g.wx.toFixed(1) + ',' + g.wy.toFixed(1) + '）',
        Math.abs(g.wx - 180) <= 4 && g.wy >= 400);
      await shot(page, '02-my-turn');
      ok('圆桌部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 2b. 五人局版面（座位最挤的一档） ---------- */
    if (section('五人局版面')) {
      const page = await open(browser, base);
      await injectGame(page, { names: ['阿星', '贝拉', '咔咔', '迪迪', '俄俄'], seed: 2024, mySeat: 0 });
      const r = await page.evaluate(() => {
        const inter = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
        const st = document.getElementById('stage').getBoundingClientRect();
        const wr = document.getElementById('stageWrap').getBoundingClientRect();
        const k = st.width / 360;
        const badge = document.querySelector('#stage .round-badge').getBoundingClientRect();
        const chips = [].map.call(document.querySelectorAll('#stage .seat'), function (s) {
          return {
            chip: s.querySelector('.seat-chip').getBoundingClientRect(),
            hp: (s.querySelector('.hp') || s.querySelector('.seat-chip')).getBoundingClientRect(),
            me: s.classList.contains('me'),
          };
        });
        const rim = [].map.call(document.querySelectorAll('#stage .seat'), function (s) {
          const b = s.getBoundingClientRect();
          const x = (b.left + b.width / 2 - st.left) / k;
          const y = (b.top + b.height / 2 - st.top) / k;
          return +Math.sqrt(Math.pow((x - 180) / 162, 2) + Math.pow((y - 302) / 182, 2)).toFixed(3);
        });
        const hands = [].map.call(document.querySelectorAll('#stage .mini-hand'), h => h.getBoundingClientRect());
        let handBadge = 0, handSeat = 0, clipped = 0;
        hands.forEach(function (h) {
          if (inter(h, badge)) handBadge++;
          chips.forEach(function (c) { if (inter(h, c.hp)) handSeat++; });
          if (h.left < wr.left - 0.6 || h.right > wr.right + 0.6 || h.top < wr.top - 0.6 || h.bottom > wr.bottom + 0.6) clipped++;
        });
        return {
          seats: document.querySelectorAll('#stage .seat').length,
          minis: hands.length, clipped: clipped, handBadge: handBadge, handSeat: handSeat, rim: rim,
          gems: [].map.call(document.querySelectorAll('#stage .mini-hand'), n => n.querySelectorAll('.gem').length),
          backs: document.querySelectorAll('#stage .my-back').length,
          handsInsideWrap: hands.every(function (h) { return h.bottom <= document.getElementById('palette').getBoundingClientRect().top + 0.5; }),
        };
      });
      ok('五人局 5 个座位 / 4 家正面手牌各 5 张 / 自己 5 张背面',
        r.seats === 5 && r.minis === 4 && r.gems.every(n => n === 5) && r.backs === 5);
      ok('五人局：玩家信息都铺在桌沿上（' + r.rim.join('/') + '）',
        r.rim.every(rr => rr > 0.93 && rr < 1.02));
      ok('五人局：手牌托盘都在可视区、未压到轮次徽章与座位芯片',
        r.clipped === 0 && r.handBadge === 0 && r.handSeat === 0);
      ok('五人局：托盘都不越进施法台', r.handsInsideWrap);
      await shot(page, '08-five');
      ok('五人局零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 3. 施法 / 连击门 / 停止 ---------- */
    if (section('施法 / 连击门 / 停止')) {
      const page = await open(browser, base);
      await injectGame(page);
      const before = await page.evaluate(() => {
        const S = AG.S, hand = S.playerCards[S.playerId];
        let idx = hand.findIndex(id => {
          const r = AB.rankOf(id);
          return r !== 0 && r !== 2; /* 跳过掷骰类，效果立刻落地 */
        });
        const immediate = idx >= 0;
        if (idx < 0) idx = 0;
        return { v: AB.rankOf(hand[idx]), immediate: immediate, hand: hand.length, used: S.usedCards.length };
      });
      /* 真实点击法术按钮（值 v 对应第 v 个按钮）→ 先弹确认框 */
      await page.locator('#palette .spell-btn').nth(before.v).click();
      await page.waitForTimeout(120);
      const dlg = await page.evaluate(() => {
        const c = document.querySelector('#modalContent');
        return {
          show: document.querySelector('#modalOverlay').classList.contains('show'),
          text: c ? c.textContent : '',
          btns: [].map.call(document.querySelectorAll('#modalContent .act-btn'), n => n.textContent.trim()),
        };
      });
      ok('点法术先弹出确认框（效果说明 / 全场已用计数 / 取消+确认）',
        dlg.show && dlg.text.indexOf('全场已用') >= 0 && dlg.text.indexOf(AB_V(before.v)) >= 0 &&
        dlg.btns.indexOf('确认施法') >= 0 && dlg.btns.indexOf('取消') >= 0);
      ok('确认框不泄露手里是否持有该法术', dlg.text.indexOf('持有') < 0 && dlg.text.indexOf('你手里') < 0);
      await shot(page, '03a-confirm');

      const preCancel = await page.evaluate(() => ({
        used: AG.S.usedCards.length, hand: AG.S.playerCards[0].length, op: AG.S.lastOp.type,
      }));
      await page.click('#modalContent .act-btn.stop');
      await page.waitForTimeout(100);
      const postCancel = await page.evaluate(() => ({
        used: AG.S.usedCards.length, hand: AG.S.playerCards[0].length, op: AG.S.lastOp.type,
        show: document.querySelector('#modalOverlay').classList.contains('show'),
      }));
      ok('点「取消」只关弹窗、引擎一点没动', !postCancel.show &&
        postCancel.used === preCancel.used && postCancel.hand === preCancel.hand && postCancel.op === preCancel.op);

      await page.locator('#palette .spell-btn').nth(before.v).click();
      await page.waitForTimeout(100);
      await page.click('#modalContent .act-btn.primary');
      await page.waitForTimeout(150);
      let mid = await page.evaluate(() => ({
        state: AG.S.state, pid: AG.S.playerId, success: AG.S.lastOp.success, card: AG.S.lastOp.card,
        hand: AG.S.playerCards[AG.S.playerId].length, used: AG.S.usedCards.length,
        secret: AG.S.secretCards.length, mine: AG.S.playerSecrets[AG.S.playerId].length,
        ok: AB.validate(AG.S).ok,
        takeBtn: document.querySelectorAll('#palette .act-btn.primary').length,
        hint: (document.querySelector('#palette .hint') || {}).textContent || '',
        off: [].map.call(document.querySelectorAll('#palette .spell-btn'), n => n.classList.contains('off')),
        can: [0, 1, 2, 3, 4, 5, 6, 7].map(v => AB.canDeclare(AG.S, AG.S.playerId, v)),
      }));
      ok('点法术按钮生效（' + AB_V(before.v) + '）：lastOp 记录成功', mid.success === 1 && mid.card === before.v);
      const fx = await page.evaluate(() => ({
        layers: document.querySelectorAll('#stage .fx-layer').length,
        proj: document.querySelectorAll('#stage .fx-proj').length,
        floats: document.querySelectorAll('#stage .fx-float').length,
      }));
      ok('施法触发飞弹/飘字特效（层 ' + fx.layers + ' · 飞弹 ' + fx.proj + ' · 飘字 ' + fx.floats + '）',
        fx.layers >= 1 && (fx.proj + fx.floats) >= 1);
      ok('成功施法消耗 1 张、手牌 5→4（' + before.hand + '→' + mid.hand + '）',
        mid.hand === before.hand - 1 && mid.used === before.used + 1);
      ok('施法后仍通过不变量', mid.ok);
      if (before.v === 3) {
        ok('猫头鹰进入取秘密状态', mid.state === 'WAIT_SEE' && mid.takeBtn === 1);
        await page.locator('#palette .act-btn.primary').click();
        await page.waitForTimeout(120);
        mid = await page.evaluate(() => ({
          state: AG.S.state, secret: AG.S.secretCards.length, mine: AG.S.playerSecrets[AG.S.playerId].length,
          off: [].map.call(document.querySelectorAll('#palette .spell-btn'), n => n.classList.contains('off')),
          can: [0, 1, 2, 3, 4, 5, 6, 7].map(v => AB.canDeclare(AG.S, AG.S.playerId, v)),
          hint: (document.querySelector('#palette .hint') || {}).textContent || '',
          ok: AB.validate(AG.S).ok,
        }));
        ok('取到 1 张秘密牌（宝库 ' + mid.secret + '，本人 ' + mid.mine + '）', mid.mine >= 1 && mid.ok);
        const take = await page.evaluate(() => ({
          reveal: document.querySelectorAll('.secret-reveal').length,
          text: (document.querySelector('.secret-reveal') || { textContent: '' }).textContent,
          mine: AG.S.playerSecrets[0].length,
        }));
        ok('取秘密时翻牌提示（' + take.text.trim() + '）', take.reveal === 1 && take.text.indexOf('秘密 +1') >= 0);
        await page.click('#stage .seat.me .sec');
        await page.waitForTimeout(120);
        const sm = await page.evaluate(() => ({
          show: document.querySelector('#modalOverlay').classList.contains('show'),
          title: (document.querySelector('#modalContent h2') || { textContent: '' }).textContent,
          items: document.querySelectorAll('#modalContent .secret-item').length,
        }));
        ok('点自己 🦉 可查看秘密牌面（' + sm.items + ' 张）',
          sm.show && sm.title.indexOf('秘密宝石') >= 0 && sm.items === take.mine);
        await page.click('#modalContent .act-btn.primary');
      } else {
        ok('即时效果法术落到连击状态', mid.state === 'WAIT_GOON');
      }
      ok('灰/亮逐格 = AB.canDeclare', JSON.stringify(mid.off) === JSON.stringify(mid.can.map(c => !c)));
      ok('连击提示写明下一张下限（' + mid.hint.trim() + '）', mid.hint.indexOf('连击中') >= 0);
      await shot(page, '03-cast');

      /* 停止：补到 5 张并交给下家 */
      await page.locator('#palette .act-btn.stop').click();
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => ({
        pid: AG.S.playerId, state: AG.S.state,
        hand: AG.S.playerCards[0].length,
        waiting: (document.querySelector('#palette .waiting-bar') || {}).textContent || '',
        spells: document.querySelectorAll('#palette .spell-btn').length,
        ok: AB.validate(AG.S).ok,
      }));
      ok('停止后手牌补到 5 张（' + after.hand + '）', after.hand === 5);
      ok('停止后轮到下家、状态 WAIT_USE', after.pid === 1 && after.state === 'WAIT_USE');
      ok('旁观视角只有等待条、没有法术按钮', after.spells === 0 && after.waiting.indexOf('等待') >= 0);
      ok('停止后仍通过不变量', after.ok);
      await shot(page, '04-waiting');
      ok('施法部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 3b. 血量槽占位 ---------- */
    if (section('血量槽')) {
      const page = await open(browser, base);
      await injectGame(page);
      await page.evaluate(() => {
        AG.S.hps = [4, 6, 2];
        ABR.render();
      });
      await page.waitForTimeout(120);
      const h = await page.evaluate(() => {
        return [].map.call(document.querySelectorAll('#stage .seat'), function (s) {
          const empty = s.querySelector('.hp-dot:not(.on)');
          const on = s.querySelector('.hp-dot.on');
          return {
            seat: s.getAttribute('data-seat'),
            on: s.querySelectorAll('.hp-dot.on').length,
            total: s.querySelectorAll('.hp-dot').length,
            emptyBg: empty ? getComputedStyle(empty).backgroundColor : '',
            onBg: on ? getComputedStyle(on).backgroundColor : '',
          };
        });
      });
      const me = h.find(x => x.seat === '0');
      ok('血量 4 时：4 个满槽 + 2 个空槽占位（' + (me ? me.on + '/' + me.total : '?') + '）',
        !!me && me.on === 4 && me.total === 6);
      ok('空血槽与已损血槽视觉可区分', !!me && me.emptyBg !== me.onBg);
      ok('血量 2 与满血玩家槽数同样保持 6 格',
        h.every(x => x.total === 6) && h.find(x => x.seat === '2').on === 2);
      await shot(page, '06b-hp4');

      /* 火球命中演示：飞弹 → 闪红 → 掉血飘字 */
      await injectGame(page);
      const crafted = await page.evaluate(() => {
        const S = AG.S;
        const at = S.leftCards.findIndex(id => AB.rankOf(id) === 6);
        if (at < 0) return false;
        const id = S.leftCards.splice(at, 1)[0];
        S.leftCards.push(S.playerCards[0][0]);
        S.playerCards[0][0] = id;
        ABR.render();
        return true;
      });
      await page.waitForTimeout(120);
      if (crafted) {
        await page.locator('#palette .spell-btn').nth(6).click();
        await page.waitForTimeout(80);
        await page.click('#modalContent .act-btn.primary');
        await page.waitForTimeout(720);
        const hit = await page.evaluate(() => ({
          float: (document.querySelector('#stage .fx-float.bad') || {}).textContent || '',
          hitSeat: document.querySelectorAll('#stage .seat.hit').length,
          hps: AG.S.hps.slice(),
        }));
        ok('火球命中：目标闪红、飘出掉血数字（' + hit.float + '，HP ' + hit.hps.join('/') + '）',
          hit.float.indexOf('-1') >= 0 && hit.hps[2] === 5 && hit.hitSeat >= 1);
        await shot(page, '03b-hit');
      }
      ok('血量槽部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 4. 旁观 / 等待（无托管代打） ---------- */
    if (section('旁观 / 等待')) {
      const page = await open(browser, base);
      await page.evaluate(() => {
        window.__onlineActive = true;
        const s = AB.newGame(['阿星', '贝拉', '咔咔'], 77);
        AG.mySeat = 1; AG.isHost = true; AG.S = s;
        ABR.showGame(); ABR.render();
      });
      await page.waitForTimeout(120);
      const t = await page.evaluate(() => ({
        waiting: (document.querySelector('#palette .waiting-bar') || {}).textContent || '',
        takeover: document.querySelectorAll('#palette .takeover-bar').length,
        spells: document.querySelectorAll('#palette .spell-btn').length,
        tags: [].map.call(document.querySelectorAll('#stage .acting-tag'), n => n.textContent),
      }));
      ok('房主也不能替别人行动：只显示等待、无托管条', t.spells === 0 && t.takeover === 0 && t.waiting.indexOf('阿星') >= 0);
      ok('座位不出现「托管」标记', t.tags.indexOf('托管') < 0);
      await shot(page, '05-waiting');

      /* 普通旁观（非房主）：同样的状态只许看 */
      await page.evaluate(() => { ABR.setView({ isHost: false }); });
      await page.waitForTimeout(100);
      const w = await page.evaluate(() => ({
        waiting: (document.querySelector('#palette .waiting-bar') || {}).textContent || '',
        spells: document.querySelectorAll('#palette .spell-btn').length,
        minis: document.querySelectorAll('#stage .mini-hand').length,
        backs: document.querySelectorAll('#stage .my-back').length,
        meTxt: document.querySelector('#stage .seat.me .seat-chip').textContent,
      }));
      ok('旁观视角只有「等待 阿星」', w.spells === 0 && w.waiting.indexOf('等待') >= 0 && w.waiting.indexOf('阿星') >= 0);
      ok('旁观时仍看得见其他两家正面手牌、自己 5 张背面', w.minis === 2 && w.backs === 5);
      ok('自己的座位标着「(你)」', w.meTxt.indexOf('(你)') >= 0);
      ok('旁观部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 5. 结算页 / 下一轮 / 终局 ---------- */
    if (section('结算 / 下一轮 / 终局')) {
      const page = await open(browser, base);

      /* 5a. 秘密加成展示（直接注入一个摊开的结算状态） */
      await page.evaluate(() => {
        window.__onlineActive = true;
        const s = AB.newGame(['阿星', '贝拉', '咔咔'], 21);
        s.state = 'WAIT_SHUFFLE';
        s.scores = [5, 4, 1];
        s.addScores = [3, 1, 0];
        s.hps = [6, 6, 0];
        s.roundEnd = { reason: 'kill', bonus: [0, 2, 0] };
        AG.mySeat = 0; AG.isHost = true; AG.S = s;
        ABR.showGame(); ABR.render();
      });
      await page.waitForTimeout(120);
      const b = await page.evaluate(() => ({
        title: (document.querySelector('#palette .rs-title') || {}).textContent || '',
        rows: document.querySelectorAll('#palette .sum-row').length,
        second: document.querySelectorAll('#palette .sum-row')[1].textContent,
        dead: document.querySelectorAll('#palette .sum-row.dead').length,
        next: document.querySelectorAll('#palette .act-btn.primary.wide').length,
      }));
      ok('结算页标题「第 1 轮结算」', b.title.indexOf('第 1 轮结算') >= 0);
      ok('结算页 3 行、死者一行变暗', b.rows === 3 && b.dead === 1);
      ok('秘密加成写在对应行（' + b.second.replace(/\s+/g, ' ') + '）', b.second.indexOf('秘密+2') >= 0);
      ok('房主看到「下一轮」按钮', b.next === 1);
      const sp0 = await page.evaluate(() => ({
        toast: (document.querySelector('.settle-toast') || {}).textContent || '',
        modal: !!document.querySelector('#modalOverlay.show'),
        reveal: document.querySelectorAll('#stage .my-reveal-card').length,
        backs: document.querySelectorAll('#stage .my-back').length,
        label: (document.querySelector('#stage .my-hand-label') || {}).textContent || '',
        locked: document.getElementById('nextRoundBtn') ? document.getElementById('nextRoundBtn').disabled : false,
      }));
      ok('触发结算显示吐司提示（' + sp0.toast.replace(/\s+/g, ' ') + '）',
        sp0.toast.indexOf('本轮结束') >= 0 && sp0.toast.indexOf('击杀') >= 0 && !sp0.modal);
      ok('结算时亮出自己手牌（' + sp0.reveal + ' 张亮牌 / ' + sp0.backs + ' 张背面）',
        sp0.reveal === 5 && sp0.backs === 0 && sp0.label.indexOf('亮牌') >= 0);
      ok('结算 3 秒内「下一轮」按钮禁用', sp0.locked === true);
      await page.waitForTimeout(60);
      await shot(page, '06-summary');

      /* 5b. 真打一手清手胜 → 结算 → 下一轮 */
      await page.evaluate(() => {
        const s = AB.newGame(['阿星', '贝拉', '咔咔'], 7);
        const keep = s.playerCards[0][0];
        s.usedCards.push.apply(s.usedCards, s.playerCards[0].slice(1));
        s.playerCards[0] = [keep];
        s.scores = [4, 2, 0];
        window.__keep = { id: keep, v: AB.rankOf(keep) };
        AG.mySeat = 0; AG.isHost = true; AG.S = s;
        ABR.showGame(); ABR.render();
      });
      await page.waitForTimeout(100);
      const keep = await page.evaluate(() => window.__keep);
      await page.locator('#palette .spell-btn').nth(keep.v).click();
      await page.waitForTimeout(100);
      await page.click('#modalContent .act-btn.primary');
      await page.waitForTimeout(120);
      /* 若抽到掷骰类，先掷骰把流程走到底 */
      let st = await page.evaluate(() => ({
        state: AG.S.state, finish: AG.S.finish, add: AG.S.addScores.slice(),
        hps: AG.S.hps.slice(), scores: AG.S.scores.slice(), ok: AB.validate(AG.S).ok,
      }));
      if (st.state === 'WAIT_DICE') {
        await page.locator('#palette .act-btn.primary').click();
        await page.waitForTimeout(100);
        st = await page.evaluate(() => ({ state: AG.S.state, finish: AG.S.finish, add: AG.S.addScores.slice(), hps: AG.S.hps.slice(), scores: AG.S.scores.slice(), ok: AB.validate(AG.S).ok }));
      }
      ok('最后一张施放成功即清手胜（state ' + st.state + '）', st.state === 'WAIT_SHUFFLE');
      ok('清手胜 +3、其余被击杀（' + st.hps.join('/') + '）', st.add[0] === 3 && st.hps[1] === 0 && st.hps[2] === 0);
      ok('总分 4+3=7，未到 8 分不结束（finish ' + st.finish + '）', st.scores[0] === 7 && st.finish === 0);
      ok('结算时牌面仍守恒', st.ok);
      const sum = await page.evaluate(() => ({
        title: (document.querySelector('#palette .rs-title') || {}).textContent || '',
        first: document.querySelector('#palette .sum-row').textContent,
        next: document.querySelectorAll('#palette .act-btn.primary.wide').length,
      }));
      ok('结算页摊开且第一行 +3（' + sum.first.replace(/\s+/g, ' ') + '）',
        sum.title.indexOf('结算') >= 0 && sum.first.indexOf('+3') >= 0);
      ok('房主可看到下一轮按钮', sum.next === 1);
      const locked = await page.evaluate(() => {
        const btn = document.getElementById('nextRoundBtn');
        return { disabled: !!btn && btn.disabled, text: btn ? btn.textContent : '' };
      });
      ok('结算 3 秒等待期内按钮不可点（' + locked.text + '）', locked.disabled && /下一轮（\d+s）/.test(locked.text));
      ok('技能动效播放期间结算提示尚未出现', !(await page.locator('#modalOverlay.show').count()) && !(await page.locator('.settle-toast').count()));
      await page.waitForSelector('.settle-toast', { timeout: 5000 });
      await page.waitForTimeout(60);
      await page.waitForTimeout(3200);
      const unlocked = await page.evaluate(() => {
        const btn = document.getElementById('nextRoundBtn');
        return { disabled: !!btn && btn.disabled, text: btn ? btn.textContent : '' };
      });
      ok('等待 3 秒后下一轮解锁（' + unlocked.text + '）', !unlocked.disabled && unlocked.text.indexOf('下一轮') >= 0);
      await page.locator('#palette .act-btn.primary.wide').click();
      await page.waitForTimeout(120);
      const nx = await page.evaluate(() => ({
        round: AG.S.round, state: AG.S.state, pid: AG.S.playerId,
        scores: AG.S.scores.slice(), hps: AG.S.hps.slice(),
        hand: AG.S.playerCards[0].length, backs: document.querySelectorAll('#stage .my-back').length,
        ok: AB.validate(AG.S).ok,
      }));
      ok('下一轮：轮次 +1、重新发牌、满血', nx.round === 1 && nx.state === 'WAIT_USE' && nx.ok &&
        nx.hand === 5 && nx.backs === 5 && nx.hps.every(h => h === 6));
      ok('下一轮保留累计分（' + nx.scores.join('/') + '）', nx.scores[0] === 7);

      /* 5c. 终局：累计分过 8 → 获胜页 */
      await page.evaluate(() => {
        const s = AB.newGame(['阿星', '贝拉', '咔咔'], 11);
        const keep = s.playerCards[0][0];
        s.usedCards.push.apply(s.usedCards, s.playerCards[0].slice(1));
        s.playerCards[0] = [keep];
        s.scores = [7, 3, 0];
        window.__keep2 = { id: keep, v: AB.rankOf(keep) };
        AG.mySeat = 0; AG.isHost = true; AG.S = s;
        ABR.showGame(); ABR.render();
      });
      await page.waitForTimeout(100);
      const keep2 = await page.evaluate(() => window.__keep2);
      await page.locator('#palette .spell-btn').nth(keep2.v).click();
      await page.waitForTimeout(100);
      await page.click('#modalContent .act-btn.primary');
      await page.waitForTimeout(100);
      let fin = await page.evaluate(() => ({ state: AG.S.state, finish: AG.S.finish, winners: AG.S.winners.slice() }));
      if (fin.state === 'WAIT_DICE') {
        await page.locator('#palette .act-btn.primary').click();
        await page.waitForTimeout(100);
        fin = await page.evaluate(() => ({ state: AG.S.state, finish: AG.S.finish, winners: AG.S.winners.slice() }));
      }
      const fp = await page.evaluate(() => ({
        title: (document.querySelector('#palette .rs-title') || {}).textContent || '',
        win: document.querySelectorAll('#palette .sum-row.win').length,
        rows: document.querySelectorAll('#palette .sum-row').length,
        back: document.querySelectorAll('#palette .act-btn.stop.wide').length,
        again: document.querySelectorAll('#palette .act-btn.primary.wide').length,
      }));
      ok('分数过 8 → 终局且阿星获胜（winners ' + fin.winners.join(',') + '）', fin.finish === 1 && fin.winners.join(',') === '0');
      ok('终局页标题带「获胜」并标出胜者行', fp.title.indexOf('获胜') >= 0 && fp.win === 1 && fp.rows === 3);
      ok('终局页有「返回大厅」', fp.back === 1);
      ok('房主终局页有「再来一局」', fp.again === 1);
      await page.waitForSelector('.settle-toast', { timeout: 5000 });
      const mem = await page.evaluate(() => {
        AG.isHost = false; ABR.render();
        return {
          wait: (document.querySelector('#palette .waiting-bar') || {}).textContent || '',
          again: document.querySelectorAll('#palette .act-btn.primary').length,
        };
      });
      ok('成员终局页显示等待房主、无「再来一局」', mem.wait.indexOf('等待房主') >= 0 && mem.again === 0);
      await page.evaluate(() => { AG.isHost = true; ABR.render(); });
      const emptyHand = await page.evaluate(() => ({
        len: AG.S.playerCards[0].length, backs: document.querySelectorAll('#stage .my-back').length,
      }));
      ok('清手后自己一张背面都不剩（引擎 ' + emptyHand.len + ' / DOM ' + emptyHand.backs + '）',
        emptyHand.len === 0 && emptyHand.backs === 0);
      await shot(page, '07-finish');

      /* 5d. 静音按钮 */
      await page.click('#muteBtn');
      await page.waitForTimeout(60);
      ok('点静音变 🔇', (await page.locator('#muteBtn').textContent()).trim() === '🔇');
      await page.click('#muteBtn');
      await page.waitForTimeout(60);
      ok('再点恢复 🔊', (await page.locator('#muteBtn').textContent()).trim() === '🔊');

      ok('结算部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }

    /* ---------- 6. 操作记录条 / 抽屉 ---------- */
    if (section('操作记录')) {
      const page = await open(browser, base);
      await injectGame(page);
      let lb = await page.evaluate(() => ({
        shown: getComputedStyle(document.getElementById('logBar')).display !== 'none',
        txt: document.getElementById('logLine').textContent,
        n: (AG.S.log || []).length,
      }));
      ok('开局日志条显示「第 1 轮开始」', lb.shown && lb.txt.indexOf('第 1 轮开始') >= 0 && lb.n >= 1);

      await page.evaluate(() => {
        const S = AG.S;
        const at = S.leftCards.findIndex(id => AB.rankOf(id) === 4);
        S.playerCards[0][0] = S.leftCards.splice(at, 1)[0];
        AG.S = AB.declare(S, 0, 4);
        ABR.render();
      });
      await page.waitForTimeout(120);
      lb = await page.evaluate(() => ({
        txt: document.getElementById('logLine').textContent,
        last: AG.S.log[AG.S.log.length - 1],
        dm: (document.querySelector('#logLine .lg-dm') || {}).textContent || '',
      }));
      ok('施法后日志条 = 最新一步（' + lb.txt + '）',
        lb.txt.indexOf('施放') >= 0 && lb.txt.indexOf('雷暴') >= 0 && lb.last.t === 'use');
      ok('日志条标出受影响者的扣血', lb.dm.indexOf('−1') >= 0);
      await shot(page, '09-logbar');

      await page.click('#logBar');
      await page.waitForTimeout(150);
      const dr = await page.evaluate(() => ({
        show: document.getElementById('modalOverlay').classList.contains('show'),
        rows: document.querySelectorAll('.lg-row').length, n: AG.S.log.length,
        latest: document.querySelectorAll('.lg-row.latest').length,
        tag: (document.querySelector('.lg-row.latest .lg-tag') || {}).textContent || '',
        round: document.querySelectorAll('.lg-round').length,
      }));
      ok('点日志条打开抽屉，列出全部 ' + dr.n + ' 步', dr.show && dr.rows === dr.n && dr.round >= 1);
      ok('抽屉标记最新一行', dr.latest === 1 && dr.tag === '最新');
      await shot(page, '10-logdrawer');
      await page.click('#modalContent .act-btn.primary');
      await page.waitForTimeout(80);
      ok('关闭抽屉', !(await page.evaluate(() => document.getElementById('modalOverlay').classList.contains('show'))));
      ok('记录部分零报错', page.__errs.length === 0);
      page.__errs.slice(0, 6).forEach(e => console.log('      · ' + e));
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log('\n' + (fail === 0 ? '✅ 全部通过' : '❌ 有失败') + '：' + pass + ' 通过 / ' + fail + ' 失败');
  if (fail) { console.log('失败项：'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
})();

function AB_V(v) {
  return ['巨龙', '幽灵', '甜梦', '猫头鹰', '雷暴', '暴风雪', '火球', '药水'][v] || String(v);
}
