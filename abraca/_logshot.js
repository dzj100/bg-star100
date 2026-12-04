/* 操作记录条/抽屉临时截图验证 */
const { chromium } = require('playwright');
const http = require('http'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream');
    res.end(b);
  });
});

server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/abraca/index.html';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(base);
  await page.waitForFunction(() => getComputedStyle(document.getElementById('init-loading-overlay')).display === 'none');
  await page.evaluate(() => document.fonts.ready);

  await page.evaluate(() => {
    window.__onlineActive = true;
    AG.mySeat = 0; AG.isHost = true;
    AG.S = AB.newGame(['阿星', '贝拉', '咔咔'], 42);
    ABR.showGame(); ABR.render();
  });
  await page.waitForTimeout(150);

  const m0 = await page.evaluate(() => {
    const g = document.getElementById('game');
    const bar = document.getElementById('logBar');
    const wrap = document.getElementById('stageWrap');
    const pal = document.getElementById('palette');
    const seat = document.querySelector('.seat .nm');
    const k = ABR ? window.AG && window.__k : 0;
    return {
      barShown: getComputedStyle(bar).display,
      barText: document.getElementById('logLine').textContent,
      barH: bar.getBoundingClientRect().height,
      topH: document.getElementById('gameTop').getBoundingClientRect().height,
      wrapH: wrap.getBoundingClientRect().height,
      palH: pal.getBoundingClientRect().height,
      namePx: seat ? parseFloat(getComputedStyle(seat).fontSize) : 0,
      stageScale: (() => {
        const st = document.getElementById('stage');
        const m = new DOMMatrixReadOnly(getComputedStyle(st).transform);
        return m.a;
      })()
    };
  });
  console.log('start:', JSON.stringify(m0), 'nameOnScreen=', (m0.namePx * m0.stageScale).toFixed(2));
  await page.screenshot({ path: path.join(__dirname, 'shots', '_log-start.png') });

  /* 强制一张雷暴给 0 号位并施放 */
  await page.evaluate(() => {
    const S = AG.S;
    const at = S.leftCards.findIndex(id => AB.rankOf(id) === 4);
    S.playerCards[0][0] = S.leftCards.splice(at, 1)[0];
    AG.S = AB.declare(S, 0, 4);
    ABR.render();
  });
  await page.waitForTimeout(200);
  const m1 = await page.evaluate(() => ({
    barText: document.getElementById('logLine').textContent,
    rows: document.querySelectorAll('#stage .fx-float').length
  }));
  console.log('after lightning:', JSON.stringify(m1));
  await page.screenshot({ path: path.join(__dirname, 'shots', '_log-lightning.png') });

  /* 出包 */
  await page.evaluate(() => {
    AG.S = AB.stop(AG.S, 0);
    AG.S.playerId = 0; AG.S.state = 'WAIT_USE'; AG.S.lastOp = { playerId: -1, type: 'NONE', card: -1, dice: 0, success: 0, lastHps: [6, 6, 6] };
    AG.S.playerCards[0] = [0]; /* rank0 巨龙 */
    AG.S = AB.declare(AG.S, 0, 7); /* 声称药水但手里没有 */
    ABR.render();
  });
  await page.waitForTimeout(150);
  const m2 = await page.evaluate(() => document.getElementById('logLine').textContent);
  console.log('after fizzle:', m2);
  await page.screenshot({ path: path.join(__dirname, 'shots', '_log-fizzle.png') });

  /* 打开抽屉 */
  await page.click('#logBar');
  await page.waitForTimeout(250);
  const m3 = await page.evaluate(() => ({
    shown: document.getElementById('modalOverlay').classList.contains('show'),
    rows: document.querySelectorAll('.lg-row').length,
    latest: document.querySelectorAll('.lg-row.latest').length,
    rounds: document.querySelectorAll('.lg-round').length,
    first: (document.querySelector('.lg-row .lg-txt') || {}).textContent,
    meta: (document.querySelector('.lg-meta') || {}).textContent
  }));
  console.log('drawer:', JSON.stringify(m3));
  await page.screenshot({ path: path.join(__dirname, 'shots', '_log-drawer.png') });

  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  server.close();
});
