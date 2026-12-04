/* 出包（巨龙失败）演示：行为采样 + 关键帧截图 */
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
  const url = 'http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=actor&n=4';
  const browser = await chromium.launch();

  /* 1) 行为采样 */
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__fxReady === true);
  await page.waitForTimeout(400);
  const rows = await page.evaluate(() => new Promise(resolve => {
    const t0 = performance.now();
    const out = [];
    window.__fxPlay(8);
    (function tick() {
      const t = Math.round(performance.now() - t0);
      const lo = AG.S.lastOp || {};
      const floats = [...document.querySelectorAll('#stage .fx-float')].map(f => f.textContent);
      out.push({ t, st: AG.S.state, ok: lo.success, dice: lo.dice, card: lo.card, hps: AG.S.hps.join(''), fl: floats.join('|'), parts: AGFX.stats().parts });
      if (t < 2800) setTimeout(tick, 60); else resolve(out);
    })();
  }));
  const brief = rows.filter((r, i) => i === 0 || r.st !== rows[i - 1].st || r.ok !== rows[i - 1].ok || r.dice !== rows[i - 1].dice || r.fl !== rows[i - 1].fl);
  console.log('trace:', JSON.stringify(brief));
  console.log('peak parts:', Math.max.apply(null, rows.map(r => r.parts)));
  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await page.close();

  /* 2) 关键帧：哑炮瞬间 / 掷骰后自扣血 */
  const shots = [
    { name: '_fz-puff', cond: () => !!document.querySelector('#stage .fx-float') },
    { name: '_fz-roll', cond: () => { const f = document.querySelector('#stage .fx-float'); return !!f && f.textContent.indexOf('-') >= 0 && AG.S.lastOp && AG.S.lastOp.dice > 0; } }
  ];
  for (const s of shots) {
    const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await p2.goto(url);
    await p2.waitForFunction(() => window.__fxReady === true);
    await p2.waitForTimeout(400);
    await p2.evaluate(() => window.__fxPlay(8));
    try {
      await p2.waitForFunction(s.cond, null, { polling: 'raf', timeout: 4000 });
      await p2.waitForTimeout(90);
      await p2.evaluate(() => document.getAnimations().forEach(a => a.pause()));
      await p2.waitForTimeout(120);
      await p2.screenshot({ path: path.join(__dirname, 'shots', s.name + '.png') });
      console.log(s.name, 'ok');
    } catch (e) {
      console.log(s.name, 'timeout');
    }
    await p2.close();
  }

  await browser.close();
  server.close();
});
