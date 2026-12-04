/* 出包魔法师OL 图标视觉验证 */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 3 });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:8080/index.html');
  await page.waitForTimeout(500);

  const card = page.locator('.game-card', { hasText: '出包魔法师OL' }).first();
  const icon = card.locator('.card-icon');
  await icon.screenshot({ path: path.join(__dirname, 'shots', '_abraca-icon-card.png') });
  console.log('card icon ok', JSON.stringify(await icon.boundingBox()));

  await page.evaluate(() => {
    const card = Array.from(document.querySelectorAll('.game-card')).find(c => c.textContent.includes('出包魔法师OL'));
    const svg = card.querySelector('.card-icon svg');
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;background:#FBF7EC;display:flex;align-items:center;justify-content:center;z-index:99999';
    const clone = svg.cloneNode(true);
    clone.style.height = '260px';
    clone.style.width = 'auto';
    d.appendChild(clone);
    document.body.appendChild(d);
  });
  await page.screenshot({ path: path.join(__dirname, 'shots', '_abraca-icon-big.png'), clip: { x: 0, y: 0, width: 390, height: 900 } });

  await page.evaluate(() => {
    const d = Array.from(document.querySelectorAll('body > div'));
    d.forEach(el => { if (el.style.zIndex === '99999') el.remove(); });
  });
  const strip = await page.evaluate(() => {
    const names = ['同词相遇OL', '狼人真言OL', '出包魔法师OL'];
    const rects = names.map(n => Array.from(document.querySelectorAll('.game-card')).find(c => c.textContent.includes(n)).getBoundingClientRect());
    const top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
    const left = Math.min(...rects.map(r => r.left)), right = Math.max(...rects.map(r => r.right));
    return { x: left - 8, y: top - 8, width: right - left + 16, height: bottom - top + 16 };
  });
  await page.screenshot({ path: path.join(__dirname, 'shots', '_abraca-icon-strip.png'), clip: strip });
  console.log('strip ok', JSON.stringify(strip), errs.length ? 'ERR ' + errs.join(' | ') : 'no errors');

  await browser.close();
})();
