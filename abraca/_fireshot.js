/* 三连陨火关键帧截图：三球同框 / 末发下坠 / 命中爆点 */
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

const TARGETS = [
  {
    name: '_f1-balls',
    cond: () => {
      const stage = document.getElementById('stage');
      const els = [...stage.querySelectorAll('.fx-fireball')];
      if (els.length < 3) return false;
      const w = document.getElementById('stageWrap').getBoundingClientRect();
      const s = new DOMMatrixReadOnly(getComputedStyle(stage).transform).a;
      return els.some(el => {
        const r = el.getBoundingClientRect();
        const y = (r.top + r.height / 2 - w.top) / s;
        return y > 55 && y < 210;
      });
    }
  },
  {
    name: '_f2-fall',
    cond: () => {
      const stage = document.getElementById('stage');
      const el = stage.querySelector('.fx-fireball:not(.sm)');
      if (!el) return false;
      const r = el.getBoundingClientRect(), w = document.getElementById('stageWrap').getBoundingClientRect();
      const s = new DOMMatrixReadOnly(getComputedStyle(stage).transform).a;
      return (r.top + r.height / 2 - w.top) / s > 120;
    }
  },
  {
    name: '_f3-boom',
    cond: () => !!document.querySelector('#stage .fx-float.bad'),
    after: 40
  }
];

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const browser = await chromium.launch();
  for (const t of TARGETS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await page.goto('http://127.0.0.1:' + port + '/abraca/fx-preview-frame.html?view=actor&n=4');
    await page.waitForFunction(() => window.__fxReady === true);
    await page.waitForTimeout(700);
    await page.evaluate(() => window.__fxPlay(6));
    await page.waitForFunction(t.cond, null, { polling: 'raf', timeout: 4000 });
    if (t.after) await page.waitForTimeout(t.after);
    const frozen = await page.evaluate(() => {
      document.getAnimations().forEach(a => a.pause());
      return document.getElementById('stage').querySelectorAll('.fx-fireball').length;
    });
    console.log(t.name, 'balls=', frozen);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(__dirname, 'shots', t.name + '.png') });
    await page.close();
  }
  await browser.close();
  server.close();
});
