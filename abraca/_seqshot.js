/* 排序验证截图：翻滚中 / 刚落定(无飘字) / 结算后 */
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
  const base = 'http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=actor&n=4';

  const cases = [
    { v: 0, tag: 'dragon' },
    { v: 2, tag: 'dream' }
  ];
  for (const c of cases) {
    const steps = [
      { name: '_seq-' + c.tag + '-tumble', cond: () => { const d = document.querySelector('#stage .fx-dice'); if (!d) return false; const a = d.getAnimations()[0]; return a && a.currentTime > 240; }, extra: 0 },
      { name: '_seq-' + c.tag + '-landed', cond: () => { const d = document.querySelector('#stage .fx-dice'); return !!d && d.classList.contains('landed') && !document.querySelector('#stage .fx-float'); }, extra: 0 },
      { name: '_seq-' + c.tag + '-after', cond: () => !!document.querySelector('#stage .fx-float'), extra: 160 }
    ];
    for (const s of steps) {
      const pg = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      await pg.goto(base);
      await pg.waitForFunction(() => window.__fxReady === true);
      await pg.waitForTimeout(400);
      await pg.evaluate(v => window.__fxPlay(v), c.v);
      try {
        await pg.waitForFunction(s.cond, null, { polling: 'raf', timeout: 5000 });
        if (s.extra) await pg.waitForTimeout(s.extra);
        await pg.evaluate(() => document.getAnimations().forEach(a => a.pause()));
        await pg.waitForTimeout(80);
        await pg.screenshot({ path: path.join(__dirname, 'shots', s.name + '.png') });
        console.log(s.name, 'ok');
      } catch (e) { console.log(s.name, 'timeout'); }
      await pg.close();
    }
  }

  await browser.close();
  server.close();
});
