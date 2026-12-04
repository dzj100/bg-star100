/* 三连陨火可见性/轨迹采样 */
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
  const n = process.argv[2] || '3';
  const view = process.argv[3] === 'watcher' ? 'watcher' : 'actor';
  const base = 'http://127.0.0.1:' + server.address().port + '/abraca/fx-preview-frame.html?view=' + view + '&n=' + n;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(base);
  await page.waitForFunction(() => window.__fxReady === true || document.querySelector('.seat'));
  await page.waitForTimeout(300);

  const data = await page.evaluate(() => new Promise(resolve => {
    const wrap = document.getElementById('stageWrap').getBoundingClientRect();
    const stage = document.getElementById('stage');
    const sm = new DOMMatrixReadOnly(getComputedStyle(stage).transform);
    const seats = [...stage.querySelectorAll('.seat')].map(s => {
      const r = s.getBoundingClientRect();
      return { seat: s.dataset.seat, x: Math.round((r.left + r.width / 2 - wrap.left) / sm.a), y: Math.round((r.top + r.height / 2 - wrap.top) / sm.a), w: Math.round(r.width / sm.a) };
    });
    const t0 = performance.now();
    const rows = [];
    window.__fxPlay(6);
    function tick() {
      const t = Math.round(performance.now() - t0);
      const els = [...stage.querySelectorAll('.fx-fireball')];
      if (els.length || t % 100 < 20) {
        rows.push({
          t,
          balls: els.map(el => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
              cls: el.className,
              x: Math.round((r.left + r.width / 2 - wrap.left) / sm.a),
              y: Math.round((r.top + r.height / 2 - wrap.top) / sm.a),
              w: Math.round(r.width / sm.a),
              op: +cs.opacity
            };
          }),
          parts: (window.AGFX && AGFX.stats) ? AGFX.stats().parts : -1
        });
      }
      if (t < 1100) requestAnimationFrame(tick); else resolve({ seats, rows });
    }
    requestAnimationFrame(tick);
  }));
  console.log('seats:', JSON.stringify(data.seats));
  console.log(JSON.stringify(data.rows, null, 0));
  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  server.close();
});
