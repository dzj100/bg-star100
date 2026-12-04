/* 排序验证：掷骰动画（0.8s）播完后，伤害/回血/出包才出现 */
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
    for (const v of [0, 2, 8, 6]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto('http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=' + view + '&n=4');
      await page.waitForFunction(() => window.__fxReady === true);
      await page.waitForTimeout(400);

      const r = await page.evaluate((V) => new Promise(resolve => {
        const t0 = performance.now();
        const out = { diceAt: null, landedAt: null, goneAt: null, floatAt: null, slashAt: null, floatTxt: '', diceTx: '' };
        window.__fxPlay(V);
        (function tick() {
          const t = Math.round(performance.now() - t0);
          const dice = document.querySelector('#stage .fx-dice');
          const fl = document.querySelector('#stage .fx-float');
          const sl = document.querySelector('#stage .fx-slash');
          if (dice && out.diceAt === null) out.diceAt = t;
          if (dice && dice.classList.contains('landed') && out.landedAt === null) out.landedAt = t;
          if (out.diceAt !== null && !dice && out.goneAt === null) out.goneAt = t;
          if (dice && !out.diceTx) out.diceTx = (dice.querySelector('.fd-num') || {}).textContent || '';
          if (fl && out.floatAt === null) { out.floatAt = t; out.floatTxt = fl.textContent; }
          if (sl && out.slashAt === null) out.slashAt = t;
          if (t < 3400) setTimeout(tick, 25); else resolve(out);
        })();
      }), v).catch(e => ({ err: e.message }));
      console.log(view, 'v' + v, JSON.stringify(r), errs.length ? 'ERR ' + errs.slice(0, 3).join(' | ') : '');
      await page.close();
    }
  }

  await browser.close();
  server.close();
});
