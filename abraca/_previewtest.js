/* 预览页验证（临时） */
const { chromium } = require('playwright');
const http = require('http'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent((q.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT)) { r.statusCode = 403; return r.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream');
    r.end(b);
  });
});

srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port + '/abraca/fx-preview.html';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1050 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(base);
  await page.waitForFunction(() => {
    const fs = document.querySelectorAll('iframe');
    return fs.length === 2 && [].every.call(fs, f => f.contentWindow && f.contentWindow.__fxReady);
  }, null, { timeout: 10000 });
  await page.waitForTimeout(600);

  const child = (view) => page.frames().find(f => f.url().indexOf('view=' + view) >= 0);

  async function snap(tag) {
    await page.waitForTimeout(450);
    for (const view of ['actor', 'watcher']) {
      const f = child(view);
      const o = await f.evaluate(() => ({
        k: (() => { const st = document.getElementById('stage'); return new DOMMatrixReadOnly(getComputedStyle(st).transform).a; })(),
        log: (document.getElementById('logLine') || {}).textContent,
        floats: [].map.call(document.querySelectorAll('#stage .fx-float'), e => e.textContent),
        layers: document.querySelectorAll('#stage .fx-layer').length,
        proj: document.querySelectorAll('#stage .fx-proj').length,
        stats: window.AGFX ? AGFX.stats() : null,
        mySeat: window.AG ? AG.mySeat : null,
        hps: window.AG && AG.S ? AG.S.hps.join(',') : '',
        err: window.__err || 0
      }));
      console.log(tag, view, JSON.stringify(o));
    }
    await page.screenshot({ path: path.join(__dirname, 'shots', '_prev-' + tag + '.png') });
  }

  /* 雷暴 */
  await page.click('.spell-btn[data-v="4"]');
  await snap('lightning');

  /* 火球 */
  await page.click('.spell-btn[data-v="6"]');
  await snap('fire');

  /* 猫头鹰：actor 有宝石归位，watcher 没有 */
  await page.click('.spell-btn[data-v="3"]');
  await page.waitForTimeout(1100);
  for (const view of ['actor', 'watcher']) {
    const f = child(view);
    const o = await f.evaluate(() => ({
      proj: document.querySelectorAll('#stage .fx-proj').length,
      gemText: (document.querySelector('.seat .gem .gv') || {}).textContent,
      log: (document.getElementById('logLine') || {}).textContent
    }));
    console.log('owl', view, JSON.stringify(o));
  }
  await page.screenshot({ path: path.join(__dirname, 'shots', '_prev-owl.png') });

  /* 巨龙：掷骰后续伤害 */
  await page.click('.spell-btn[data-v="0"]');
  await page.waitForTimeout(1000);
  for (const view of ['actor', 'watcher']) {
    const f = child(view);
    const o = await f.evaluate(() => ({
      log: (document.getElementById('logLine') || {}).textContent,
      floats: [].map.call(document.querySelectorAll('#stage .fx-float'), e => e.textContent),
      slash: document.querySelectorAll('#stage .fx-slash').length
    }));
    console.log('dragon', view, JSON.stringify(o));
  }
  await page.screenshot({ path: path.join(__dirname, 'shots', '_prev-dragon.png') });

  /* 5 人重播 */
  await page.click('#nSeg button[data-n="5"]');
  await page.waitForTimeout(900);
  const f5 = child('actor');
  const o5 = await f5.evaluate(() => ({
    n: AG.S ? AG.S.N : 0, seats: document.querySelectorAll('#stage .seat').length,
    log: (document.getElementById('logLine') || {}).textContent
  }));
  console.log('5p', JSON.stringify(o5));
  await page.screenshot({ path: path.join(__dirname, 'shots', '_prev-5p.png') });

  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  srv.close();
});
