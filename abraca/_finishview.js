/* 终局页成员视角验证：等待房主操作 */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:8080/abraca/index.html');
  await page.waitForFunction(() => window.ABR && window.AB && window.AG);
  await page.evaluate(() => {
    window.__onlineActive = true;
    const s = AB.newGame(['阿星', '贝拉', '咔咔'], 12345);
    s.round = 2; s.scores = [10, 3, 0]; s.finish = 1; s.winners = [0]; s.state = 'WAIT_USE';
    AG.S = s; AG.mySeat = 1; AG.isHost = false;
    ABR.showGame(); ABR.render();
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getAnimations().forEach(a => a.pause()));
  await page.screenshot({ path: path.join(__dirname, 'shots', '_finish-member.png') });
  console.log('ok', errs.length ? 'ERR ' + errs.join(' | ') : 'no errors');
  await browser.close();
})();
