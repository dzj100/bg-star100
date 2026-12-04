/* 骰子动画验证：发起方/旁观方都出现 .fx-dice，翻滚 + 落定 0.8s */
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
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto('http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=' + view + '&n=4');
    await page.waitForFunction(() => window.__fxReady === true);
    await page.waitForTimeout(500);

    const trace = await page.evaluate(() => new Promise(resolve => {
      const out = [];
      const t0 = performance.now();
      window.__fxPlay(0);
      let seen = false, done = false;
      (function tick() {
        const t = Math.round(performance.now() - t0);
        const die = document.querySelector('#stage .fx-dice');
        const pill = document.querySelector('#stage .dice');
        if (die) seen = true;
        if (seen) {
          out.push({
            t,
            die: !!die,
            landed: die ? die.classList.contains('landed') : false,
            num: die ? (die.querySelector('.fd-num') || {}).textContent : '',
            pillOp: pill ? getComputedStyle(pill).opacity : '',
            rolling: document.getElementById('stage').classList.contains('rolling')
          });
        }
        if (seen && !die && !done) { done = true; }
        if (t < 2400) setTimeout(tick, 40); else resolve(out);
      })();
    }));
    const first = trace[0] || null, last = trace[trace.length - 1] || null;
    const landedAt = (trace.find(r => r.landed) || {}).t;
    const goneAt = (() => { for (let i = 0; i < trace.length; i++) if (trace[i].t > 700 && !trace[i].die) return trace[i].t; return null; })();
    console.log(view, JSON.stringify({ first, landedAt, goneAt, frames: trace.length, last, errs }));

    /* 翻滚中截图 */
    const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await p2.goto('http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=' + view + '&n=4');
    await p2.waitForFunction(() => window.__fxReady === true);
    await p2.waitForTimeout(500);
    await p2.evaluate(() => window.__fxPlay(0));
    await p2.waitForFunction(() => {
      const a = document.querySelector('#stage .fx-dice');
      if (!a) return false;
      const an = a.getAnimations()[0];
      return an && an.currentTime > 260;
    }, null, { polling: 'raf', timeout: 4000 }).catch(() => {});
    await p2.evaluate(() => document.getAnimations().forEach(a => a.pause()));
    await p2.waitForTimeout(100);
    await p2.screenshot({ path: path.join(__dirname, 'shots', '_dice-' + view + '-tumble.png') });
    await p2.close();

    /* 落定截图 */
    const p3 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await p3.goto('http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=' + view + '&n=4');
    await p3.waitForFunction(() => window.__fxReady === true);
    await p3.waitForTimeout(500);
    await p3.evaluate(() => window.__fxPlay(0));
    await p3.waitForFunction(() => {
      const a = document.querySelector('#stage .fx-dice');
      return !!a && a.classList.contains('landed');
    }, null, { polling: 'raf', timeout: 4000 }).catch(() => {});
    await p3.waitForTimeout(120);
    await p3.evaluate(() => document.getAnimations().forEach(a => a.pause()));
    await p3.waitForTimeout(100);
    await p3.screenshot({ path: path.join(__dirname, 'shots', '_dice-' + view + '-landed.png') });
    await p3.close();

    await page.close();
  }

  await browser.close();
  server.close();
});
