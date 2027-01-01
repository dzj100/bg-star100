'use strict';
/* 临时检查：目录页渲染 + 卡片跳转 + 落地页返回 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
const server = http.createServer(function (req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let abs = path.normalize(path.join(ROOT, urlPath));
  if (abs.indexOf(ROOT) !== 0) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) abs = path.join(abs, 'index.html');
  if (!fs.existsSync(abs)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(abs)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(abs).pipe(res);
});
(async function () {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/escape-room/index.html';
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console.error: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) problems.push('HTTP ' + r.status() + ' ' + r.url()); });

  let ok = 0, fail = 0;
  const check = (cond, msg) => { if (cond) { ok++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } };

  // 1. 无参数 → 目录页
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForSelector('.es-chapter-card', { timeout: 8000 });
  const cardTitles = await page.$$('.es-chapter-card .es-chapter-title');
  check(cardTitles.length === 2, '目录页应列出 2 张章节卡片，实际 ' + cardTitles.length + ' 张');
  const title0 = await page.textContent('.es-chapter-card:nth-child(1) .es-chapter-title');
  const title1 = await page.textContent('.es-chapter-card:nth-child(2) .es-chapter-title');
  check(title0.indexOf('纸新娘') >= 0, '第一张卡片应为纸新娘，实际：' + title0);
  check(title1.indexOf('子夜上载') >= 0, '第二张卡片应为子夜上载，实际：' + title1);
  const cardTexts = await page.evaluate(function () {
    return Array.prototype.map.call(document.querySelectorAll('.es-chapter-card'), function (el) { return el.textContent; });
  });
  check(cardTexts.every(function (t) { return t.indexOf('第一章') < 0 && t.indexOf('第二章') < 0; }), '卡片不应出现「第X章」表述');
  const imgsOk = await page.evaluate(function () {
    var imgs = document.querySelectorAll('.es-chapter-card .es-chapter-img');
    return imgs.length === 2 && Array.prototype.every.call(imgs, function (im) { return im.complete && im.naturalWidth > 0; });
  });
  check(imgsOk, '两张封面图应存在且加载成功');
  const tagCount = await page.$$eval('.es-chapter-card:nth-child(1) .es-chapter-tag', function (els) { return els.length; });
  check(tagCount >= 3, '首张卡片标签行应有主题/难度/人数/时长等标签，实际 ' + tagCount + ' 个');
  await page.screenshot({ path: path.join(__dirname, 'shots', 'chk-01-catalog.png') });

  // 2. 点卡片 → ?chapter=paper-bride 落地页
  await page.click('.es-chapter-card');
  await page.waitForSelector('.es-landing-title', { timeout: 8000 });
  check(page.url().indexOf('chapter=paper-bride') >= 0, '跳转后 URL 应带 chapter=paper-bride');
  check((await page.textContent('.es-landing-title')).indexOf('纸新娘') >= 0, '落地页标题应为纸新娘');
  check(await page.$('.es-landing-back') !== null, '落地页应有「← 选择章节」返回链接');
  check((await page.textContent('.es-landing-kicker')).indexOf('民国怪谈') >= 0, '落地页 kicker 应显示主题副题（民国怪谈）');
  check((await page.textContent('.es-landing-kicker')).indexOf('第一章') < 0, '落地页不应再出现「第X章」表述');

  // 3. 返回目录
  await page.click('.es-landing-back');
  await page.waitForSelector('.es-chapter-card', { timeout: 8000 });
  check(!/[?&]chapter=/.test(page.url()), '返回后 URL 应去掉 chapter 参数');

  // 4. 建档并产生一次存档后，目录卡片显示"有存档"
  await page.click('.es-chapter-card');
  await page.waitForSelector('[data-act="new"]', { timeout: 8000 });
  await page.click('[data-act="new"]');
  await page.waitForSelector('#es-hud:not([hidden])', { timeout: 6000 });
  // 做一次交互触发 refreshDerived → saveLocal
  await page.evaluate(function () { window.ESApp.dispatch({ type: 'interact', id: 'o_r1_almanac', actor: 'local' }); });
  await page.waitForTimeout(400);
  check(await page.evaluate(function () { return !!localStorage.getItem('escape-room-save-v1:paper-bride'); }), '交互后应产生本地存档');
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForSelector('.es-chapter-save', { timeout: 8000 });
  check((await page.textContent('.es-chapter-save')).indexOf('有存档') >= 0, '有存档时卡片应显示存档徽标');
  await page.screenshot({ path: path.join(__dirname, 'shots', 'chk-02-catalog-save.png') });

  console.log(fail === 0 ? '全部通过 ✓ (' + ok + ')' : '失败 ' + fail + ' 项');
  console.log(problems.length ? '问题:\n' + problems.join('\n') : '无 pageerror/console.error/HTTP≥400 ✓');
  await browser.close();
  server.close();
  process.exit(fail === 0 && problems.length === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
