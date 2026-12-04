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
  await page.goto(base);
  await page.waitForFunction(() => getComputedStyle(document.getElementById('init-loading-overlay')).display === 'none');
  await page.evaluate(() => {
    window.__onlineActive = true;
    const s = AB.newGame(['A', 'B', 'C'], 42);
    AG.mySeat = 1; AG.isHost = false; AG.S = s;
    ABR.showGame(); ABR.render();
    /* 让远端座位 0 手里有雷暴（rank 4），再模拟收到远端推送 */
    const cur = AG.S;
    const at = cur.leftCards.findIndex(id => AB.rankOf(id) === 4);
    const id = cur.leftCards.splice(at, 1)[0];
    cur.playerCards[0][0] = id;
    ABR.render(); /* 让 prev 与 next 分离 */
    window.__remoteNext = function (twice) {
      const next = AB.declare(AG.S, 0, 4);
      AG.S = next;
      ABR.showGame();
      ABR.render();            /* applyRow 的 render */
      if (twice) ABR.render(); /* subscribe 随后的补渲染 */
    };
  });
  async function run(label, twice) {
    await page.evaluate((tw) => {
      const s = AB.newGame(['A', 'B', 'C'], 42);
      AG.mySeat = 1; AG.isHost = false; AG.S = s;
      ABR.showGame(); ABR.render();
      const at = s.leftCards.findIndex(id => AB.rankOf(id) === 4);
      const id = s.leftCards.splice(at, 1)[0];
      s.playerCards[0][0] = id;
      ABR.render();
      window.__later(function () { window.__remoteNext(tw); }, 0);
    }, twice);
    await page.waitForTimeout(500);
    const dbg = await page.evaluate(() => ({
      floats: [].map.call(document.querySelectorAll('#stage .fx-float'), e => e.textContent),
      layers: document.querySelectorAll('#stage .fx-layer').length,
      stats: window.AGFX.stats()
    }));
    console.log(label, JSON.stringify(dbg));
  }
  await page.evaluate(() => { window.__later = (fn, ms) => setTimeout(fn, ms); });
  await run('single-render ', false);
  await run('double-render ', true);
  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  server.close();
});
