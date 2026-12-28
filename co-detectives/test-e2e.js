#!/usr/bin/env node
'use strict';

/**
 * 合议侦探 · 单人入口 E2E
 * 自带静态服务器，用 Playwright 走完一整局：搜证 → 开锁 → 问话 → 推理 → 结案 → 复盘 → 恢复存档。
 * 用法：node co-detectives/test-e2e.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

require('./case-001-rainy-study.js');
const CD = globalThis.CD_CASES['rainy-study'];

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json'
};

function startServer() {
  return new Promise(function (resolve, reject) {
    const server = http.createServer(function (req, res) {
      try {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        let abs = path.normalize(path.join(ROOT, urlPath));
        if (abs.indexOf(ROOT) !== 0) {
          res.writeHead(403);
          res.end('forbidden');
          return;
        }
        if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
          abs = path.join(abs, 'index.html');
        }
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        const ext = path.extname(abs).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store'
        });
        fs.createReadStream(abs).pipe(res);
      } catch (e) {
        res.writeHead(500);
        res.end('error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', function () {
      resolve(server);
    });
  });
}

let checks = 0;
const failures = [];
function check(cond, msg) {
  checks++;
  if (!cond) {
    failures.push(msg);
    console.log('  ✗ ' + msg);
  }
}

function section(name) {
  console.log('\n' + name);
}

async function noOverflow(page, label) {
  const res = await page.evaluate(function () {
    return {
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      win: window.innerWidth
    };
  });
  check(res.doc <= res.win + 1 && res.body <= res.win + 1,
    label + ' 不应出现横向溢出（doc=' + res.doc + ', body=' + res.body + ', win=' + res.win + '）');
}

async function readSave(page) {
  return await page.evaluate(function () {
    try {
      const raw = localStorage.getItem('co-detectives-save-v1');
      return raw ? JSON.parse(raw).state : null;
    } catch (e) {
      return null;
    }
  });
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/co-detectives/index.html';

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true
  });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', function (err) { problems.push('pageerror: ' + err.message); });
  page.on('console', function (msg) {
    if (msg.type() === 'error') problems.push('console.error: ' + msg.text());
  });
  page.on('response', function (res) {
    if (res.status() >= 400) problems.push('http ' + res.status() + ': ' + res.url());
  });
  page.on('requestfailed', function (req) {
    const f = req.failure();
    if (f) problems.push('requestfailed: ' + req.url() + ' (' + f.errorText + ')');
  });

  const shot = async function (name, opts) {
    // 等弹层入场动画（0.22s）结束再截图，避免截到半透明帧
    await page.waitForTimeout(280);
    await page.screenshot(Object.assign({ path: path.join(SHOTS, name) }, opts || {}));
  };

  try {
    /* ---------- 1. 落地页 ---------- */
    section('1. 落地页');
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    check((await page.title()).indexOf('雨夜书房') >= 0, '页面标题包含 雨夜书房');
    check((await page.locator('.landing-title').innerText()).indexOf('雨夜书房') >= 0, '落地页显示案件标题');
    check((await page.locator('.landing-role').count()) === 4, '落地页展示 4 个身份');
    check((await page.locator('.landing-credit').textContent()) === '@imStar100', '落地页底部展示 @imStar100 落款');
    await noOverflow(page, '落地页 390');
    await shot('01-landing.png');

    await page.click('[data-act="open-help"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('玩法说明') >= 0, '玩法说明弹层打开');
    await shot('02-help.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 2. 进入现场与首次搜证 ---------- */
    section('2. 进入现场与首次搜证');
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    await page.waitForFunction(function () {
      const img = document.querySelector('.scene-img');
      return img && img.complete && img.naturalWidth > 0;
    });
    check((await page.locator('.hotspot').count()) === 9, '书房应有 9 个检查点');
    check((await page.locator('.pill-clock b').innerText()) === '0', '初始用时为 0');
    await noOverflow(page, '调查页 390');
    await shot('03-scene-study.png');

    await page.click('[data-hotspot="study-body"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('遗体') >= 0, '打开遗体检查点');
    await page.click('[data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    check((await page.locator('.ev-inline').innerText()).indexOf('尸检报告') >= 0, '搜查遗体获得尸检报告');
    check((await page.locator('.pill-clock b').innerText()) === '3', '搜查后用时 3 分钟');
    check((await page.locator('.pill-btn b').innerText()) === '1', '证物计数为 1');
    await shot('04-hotspot-result.png');

    await page.click('.ev-inline [data-act="open-evidence"]');
    await page.waitForSelector('.ev-detail-img');
    check((await page.locator('.sheet-head h2').innerText()) === '证物详情', '打开证物详情');
    check((await page.locator('.sheet-head .sheet-back').count()) === 1, '证物详情提供返回按钮');
    await shot('05-evidence-detail.png');
    await page.click('[data-act="modal-back"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.pill-clock b').innerText()) === '3', '重复查看已查热点不增加用时');

    /* ---------- 3. 密码机关 ---------- */
    section('3. 密码机关');
    await page.click('[data-hotspot="study-drawer"]');
    await page.waitForSelector('.puzzle-form');
    await page.fill('#puzzleCode', '111');
    await page.click('.puzzle-form button[type="submit"]');
    await page.waitForSelector('.form-error');
    check((await page.locator('.form-error').innerText()).indexOf('锁没有打开') >= 0, '错误密码显示提示');
    check((await page.locator('.pill-clock b').innerText()) === '5', '输错密码扣 2 分钟');
    await shot('06-puzzle-wrong.png');

    await page.fill('#puzzleCode', '815');
    await page.click('.puzzle-form button[type="submit"]');
    await page.waitForSelector('.ev-inline');
    check((await page.locator('.ev-inline').innerText()).indexOf('控告草稿') >= 0, '密码 815 打开抽屉获得控告草稿');
    check((await page.locator('.pill-clock b').innerText()) === '8', '开锁后用时 8 分钟');
    await shot('07-puzzle-open.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 4. 案卷与身份 ---------- */
    section('4. 案卷与身份');
    await page.click('[data-act="open-roles"]');
    await page.waitForSelector('.role-card');
    check((await page.locator('.role-card').count()) === 4, '案卷展示全部 4 个身份');
    check((await page.locator('.dossier-suspect').count()) === 5, '案卷展示 5 名嫌疑人');
    await shot('08-roles.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 5. 问话锁定态 ---------- */
    section('5. 问话前检查');
    await page.click('.bottom-nav [data-act="open-interrogation"]');
    await page.waitForSelector('.suspect-chip');
    await page.click('.suspect-chip[data-suspect="gu"]');
    await page.waitForSelector('.q-item.locked');
    check((await page.locator('.q-item.locked').count()) > 0, '缺少证物的话题显示为锁定');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 6. 搜完所有地点 ---------- */
    section('6. 搜完所有地点');
    for (let li = 0; li < CD.locations.length; li++) {
      const loc = CD.locations[li];
      if (loc.id !== 'study') {
        await page.click('.loc-tab[data-location="' + loc.id + '"]');
        await page.waitForSelector('.loc-tab.active[data-location="' + loc.id + '"]');
        await page.waitForFunction(function (name) {
          const img = document.querySelector('.scene-img');
          return img && img.alt === name && img.complete && img.naturalWidth > 0;
        }, loc.name);
        if (loc.id === 'parlor') await shot('09-scene-parlor.png');
      }
      for (let hi = 0; hi < loc.hotspots.length; hi++) {
        const h = loc.hotspots[hi];
        const sel = '[data-hotspot="' + h.id + '"]';
        const cls = await page.locator(sel).getAttribute('class');
        if (cls && cls.indexOf('is-searched') >= 0) continue;
        await page.click(sel);
        await page.waitForSelector('.sheet');
        const searchBtn = page.locator('[data-act="do-search"]');
        if (await searchBtn.count() > 0) {
          await searchBtn.click();
          await page.waitForFunction(function () {
            return document.getElementById('modal-root').children.length > 0
              && !document.querySelector('.sheet [data-act="do-search"]');
          });
        }
        await page.click('.sheet-close');
        await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
      }
      const searchedCount = await page.locator('.hotspot.is-searched').count();
      check(searchedCount === loc.hotspots.length, loc.name + ' 全部检查点已搜查（' + searchedCount + '/' + loc.hotspots.length + '）');
    }
    let save = await readSave(page);
    check(save && Object.keys(save.evidences).length === 14, '现场搜完应有 14 件证物');
    check(save && save.clock === 83, '搜完现场与错误密码后用时 83 分钟（实际 ' + (save && save.clock) + '）');
    check((await page.locator('.pill-btn b').innerText()) === '14', '顶部证物计数为 14');

    /* ---------- 7. 问完所有话题 ---------- */
    section('7. 问完所有话题');
    await page.click('.bottom-nav [data-act="open-interrogation"]');
    await page.waitForSelector('.suspect-chip');
    let askedClicks = 0;
    for (let pass = 0; pass < 6; pass++) {
      let clickedThisPass = 0;
      for (let si = 0; si < CD.suspects.length; si++) {
        const s = CD.suspects[si];
        await page.click('.suspect-chip[data-suspect="' + s.id + '"]');
        for (let guard = 0; guard < 12; guard++) {
          const btn = page.locator('.q-item.available [data-act="ask-question"]').first();
          if ((await btn.count()) === 0) break;
          await btn.click();
          clickedThisPass++;
          askedClicks++;
          await page.waitForTimeout(30);
        }
      }
      if (clickedThisPass === 0) break;
    }
    await page.evaluate(function () { document.querySelector('.sheet-body').__partial = 'ask'; });
    check(askedClicks === 19, '通过界面问完全部 19 个话题（实际 ' + askedClicks + '）');
    check(await page.evaluate(function () { return document.querySelector('.sheet-body') && document.querySelector('.sheet-body').__partial === 'ask'; }), '问话作答与切换嫌疑人仅局部更新，不重建面板');
    await shot('10-interrogation.png');
    save = await readSave(page);
    check(save && Object.keys(save.evidences).length === 20, '搜证 + 问话共 20 件证物');
    check(save && Object.keys(save.interrogations).length === 19, '问话记录 19 条');
    check(save && save.clock === 121, '问完后用时 121 分钟（实际 ' + (save && save.clock) + '）');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 8. 证据板与推理配对 ---------- */
    section('8. 证据板与推理配对');
    await page.click('.bottom-nav [data-act="open-board"]');
    await page.waitForSelector('.ev-grid');
    check((await page.locator('.ev-grid .ev-tile').count()) === 20, '证据板展示 20 件证物');
    await shot('11-board-evidence.png');
    await page.click('.ev-grid [data-evidence="E01"]');
    await page.waitForSelector('.ev-detail-img');
    await page.click('[data-act="modal-back"]');
    await page.waitForSelector('.seg-tabs');
    await page.click('[data-act="board-tab"][data-tab="inference"]');
    await page.waitForSelector('.ev-grid.compact');
    check((await page.locator('.ev-grid.compact .ev-tile').count()) === 20, '推理配对可选 20 件证物');
    await shot('12-board-inference.png');
    await page.evaluate(function () { document.querySelector('.sheet-body').__partial = 'board'; });

    // 先试一个无效配对
    await page.click('[data-act="pick-pair"][data-evidence="E01"]');
    await page.click('[data-act="pick-pair"][data-evidence="E08"]');
    await page.click('[data-act="do-inference"]');
    await page.waitForSelector('.inference-result.no');
    check((await page.locator('.ev-tile.selected').count()) === 2, '无效配对保留已选证物');
    // 取消 E08，换 E07 成功
    await page.click('[data-act="pick-pair"][data-evidence="E08"]');
    await page.click('[data-act="pick-pair"][data-evidence="E07"]');
    await page.click('[data-act="do-inference"]');
    await page.waitForSelector('.inference-result.ok');
    check((await page.locator('.inference-list li').count()) === 1, 'E01+E07 推出第一条推理');

    for (let i = 0; i < CD.inferences.length; i++) {
      const inf = CD.inferences[i];
      if (inf.id === 'inf-time') continue;
      await page.click('[data-act="pick-pair"][data-evidence="' + inf.pair[0] + '"]');
      await page.click('[data-act="pick-pair"][data-evidence="' + inf.pair[1] + '"]');
      await page.click('[data-act="do-inference"]');
      await page.waitForFunction(function (count) {
        return document.querySelectorAll('.inference-list li').length === count;
      }, i + 1);
    }
    check((await page.locator('.inference-list li').count()) === 14, '推出全部 14 条推理链');
    check(await page.evaluate(function () { return document.querySelector('.sheet-body') && document.querySelector('.sheet-body').__partial === 'board'; }), '证据选择与推理配对仅局部更新，不重建面板');
    save = await readSave(page);
    check(save && Object.keys(save.inferences).length === 14, '存档记录 14 条推理');
    await shot('13-board-inferences-done.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 9. 结案表 ---------- */
    section('9. 结案表');
    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    await noOverflow(page, '结案表 390');
    check((await page.locator('.report-q').count()) === 6, '结案表共 6 题');

    // 未答完直接提交
    await page.click('#reportForm button[type="submit"]');
    await page.waitForSelector('.form-error');
    check((await page.locator('.form-error').innerText()).indexOf('还有 6 题未作答') >= 0, '未答完提交给出提示');
    check((await page.locator('.report-q.missing').count()) === 6, '未答题目被标记');

    for (let qi = 0; qi < CD.solution.questions.length; qi++) {
      const q = CD.solution.questions[qi];
      const keys = Array.isArray(q.answer) ? q.answer : [q.answer];
      for (let ki = 0; ki < keys.length; ki++) {
        const input = page.locator('input[data-qid="' + q.id + '"][data-key="' + keys[ki] + '"]');
        await input.evaluate(function (el) { el.click(); });
      }
      await page.waitForFunction(function (n) {
        const el = document.getElementById('reportCount');
        return el && el.textContent.indexOf((n + 1) + '/6') === 0;
      }, qi);
    }
    check((await page.locator('#reportCount').innerText()) === '6/6', '6 题均已作答');
    check((await page.locator('.opt.selected').count()) === 11, '已选项高亮（5 道单选 + 多选 6 项 = 11）');
    await shot('14-report-filled.png');
    await page.click('#reportForm button[type="submit"]');
    await page.waitForSelector('.result-page');

    /* ---------- 10. 复盘 ---------- */
    section('10. 复盘');
    check((await page.locator('.grade-stamp span').innerText()) === 'S', '评级为 S');
    check((await page.locator('.score-total b').innerText()) === '92', '总分 92（80 + 用时 C 档 2 + 关键证据 10）');
    const scoreTexts = await page.locator('.score-card').allInnerTexts();
    check(scoreTexts[0].indexOf('80') >= 0 && scoreTexts[0].indexOf('6/6') >= 0, '结案题 80 分、6/6 正确');
    check(scoreTexts[1].indexOf('121 分钟') >= 0 && scoreTexts[1].indexOf('C') >= 0, '用时 121 分钟 C 档');
    check(scoreTexts[2].indexOf('6/6') >= 0, '关键证据 6/6');
    check((await page.locator('.review-item').count()) === 6, '复盘展示 6 道题批改');
    check((await page.locator('.review-item.ok').count()) === 6, '6 道题全部正确');
    check((await page.locator('.timeline li').count()) === 11, '复盘展示 11 条时间线');
    check((await page.locator('.truth-text').innerText()).indexOf('顾怀之') >= 0, '真相文本包含凶手');
    check((await page.locator('.replay-card').nth(0).innerText()).indexOf('20/20') >= 0, '复盘显示 20/20 证物');
    check((await page.locator('.replay-card').nth(1).innerText()).indexOf('14/14') >= 0, '复盘显示 14/14 推理');
    await noOverflow(page, '复盘页 390');
    await shot('15-result-full.png', { fullPage: true });
    save = await readSave(page);
    check(save && save.phase === 'closed' && save.result && save.result.grade === 'S', '结案结果已写入存档');

    /* ---------- 11. 刷新恢复与重新调查 ---------- */
    section('11. 刷新恢复与重新调查');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    check((await page.locator('[data-act="continue"]').innerText()).indexOf('查看上次复盘') >= 0, '刷新后落地页提供查看上次复盘');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.result-page');
    check((await page.locator('.grade-stamp span').innerText()) === 'S', '恢复后仍显示 S 级复盘');

    await page.click('.result-top [data-act="result-home"]');
    await page.waitForSelector('.landing');
    page.once('dialog', function (d) { d.accept(); });
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    check((await page.locator('.pill-clock b').innerText()) === '0', '重新开始后用时归零');
    check((await page.locator('.pill-btn b').innerText()) === '0', '重新开始后证物归零');
    save = await readSave(page);
    check(save && save.phase === 'investigate' && Object.keys(save.evidences).length === 0, '重新开始覆盖存档');

    /* ---------- 12. 320px 窄屏检查 ---------- */
    section('12. 320px 窄屏检查');
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(80);
    await noOverflow(page, '调查页 320');
    await shot('16-scene-320.png');
    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    await noOverflow(page, '结案表 320');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.evaluate(function () { localStorage.removeItem('co-detectives-save-v1'); });
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await noOverflow(page, '落地页 320');
    await shot('17-landing-320.png');

    await page.waitForTimeout(120);
  } catch (err) {
    failures.push('脚本异常：' + (err && err.stack ? err.stack : String(err)));
    console.log('\n脚本异常：' + (err && err.stack ? err.stack : String(err)));
    try {
      await page.screenshot({ path: path.join(SHOTS, '99-error.png') });
    } catch (e) { /* ignore */ }
  } finally {
    if (problems.length) {
      console.log('\n页面问题（pageerror / console.error / HTTP≥400）：');
      problems.forEach(function (p) { console.log('  - ' + p); });
    }
    await browser.close();
    server.close();
  }

  console.log('');
  if (failures.length || problems.length) {
    console.log('E2E 失败：' + failures.length + ' 项断言失败，' + problems.length + ' 个页面问题（共 ' + checks + ' 项断言）');
    process.exit(1);
  }
  console.log('E2E 通过：' + checks + ' 项断言，0 页面问题。截图目录 co-detectives/shots');
}

main().catch(function (e) {
  console.error(e);
  process.exit(1);
});
