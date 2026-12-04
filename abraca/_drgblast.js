/* 巨龙「全屏炸」验证：时序 + 粒子峰值 + 关键帧截图 */
const { chromium } = require('playwright');
const http = require('http'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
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
  const port = server.address().port;
  const browser = await chromium.launch();

  for (const view of ['actor', 'watcher']) {
    const base = 'http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=' + view + '&n=4';

    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(base);
    await page.waitForFunction(() => window.__fxReady === true);
    await page.waitForTimeout(400);
    const tr = await page.evaluate(() => new Promise(resolve => {
      const t0 = performance.now();
      const out = { dice: null, firstFloat: null, slash: null, partsMax: 0, flashEls: 0 };
      window.__fxPlay(0);
      (function tick() {
        const t = Math.round(performance.now() - t0);
        const q = s => document.querySelector('#stage ' + s);
        if (q('.fx-dice') && out.dice === null) out.dice = t;
        if (q('.fx-float.bad') && out.firstFloat === null) out.firstFloat = t;
        if (q('.fx-slash') && out.slash === null) out.slash = t;
        out.flashEls = Math.max(out.flashEls, document.querySelectorAll('.fx-flash').length);
        out.partsMax = Math.max(out.partsMax, AGFX.stats().parts);
        if (t < 3600) setTimeout(tick, 25); else resolve(out);
      })();
    }));
    console.log(view, JSON.stringify(tr), errs.length ? 'ERR ' + errs.slice(0, 3).join(' | ') : '');
    await page.close();

    const shots = [
      { name: '_drg-' + view + '-blast', wait: 50 },
      { name: '_drg-' + view + '-mid', wait: 360 }
    ];
    for (const s of shots) {
      const pg = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      await pg.goto(base);
      await pg.waitForFunction(() => window.__fxReady === true);
      await pg.waitForTimeout(400);
      await pg.evaluate(() => window.__fxPlay(0));
      try {
        await pg.waitForFunction(() => !!document.querySelector('#stage .fx-float.bad'), null, { polling: 'raf', timeout: 6000 });
        await pg.waitForTimeout(s.wait);
        await pg.evaluate(() => document.getAnimations().forEach(a => a.pause()));
        await pg.waitForTimeout(60);
        await pg.screenshot({ path: path.join(__dirname, 'shots', s.name + '.png') });
        console.log(s.name, 'ok');
      } catch (e) { console.log(s.name, 'timeout'); }
      await pg.close();
    }
  }

  await browser.close();
  server.close();
});
