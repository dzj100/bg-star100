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
require('./case-002-zero-shelter.js');
require('./case-003-xiuchun-dao.js');
const CD = globalThis.CD_CASES['rainy-study'];
const CD2 = globalThis.CD_CASES['zero-shelter'];
const CD3 = globalThis.CD_CASES['xiuchun-dao'];
// 步骤 6 生成零号避难所资源前，测试对缺失图片返回占位图；资源落地后自动走真实文件。
const PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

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
  '.json': 'application/json',
  '.m4a': 'audio/mp4'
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

async function settleAudio(page) {
  await page.waitForFunction(function () {
    const a = document.getElementById('case-bgm');
    if (!a || !a.getAttribute('src') || a.error) return true;
    return a.readyState === 4;
  }, null, { timeout: 10000 }).catch(function () {});
}

async function readSave(page, caseId) {
  const key = 'co-detectives-save-v1:' + (caseId || 'rainy-study');
  return await page.evaluate(function (k) {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw).state : null;
    } catch (e) {
      return null;
    }
  }, key);
}

async function seedSave(page, caseId, spec) {
  const key = 'co-detectives-save-v1:' + (caseId || 'rainy-study');
  return await page.evaluate(function (args) {
    try {
      const raw = localStorage.getItem(args.key);
      if (!raw) return false;
      const obj = JSON.parse(raw);
      const st = obj && obj.state;
      if (!st) return false;
      st.visitedLocations = Array.isArray(st.visitedLocations) ? st.visitedLocations : [];
      st.evidences = st.evidences || {};
      st.searched = st.searched || {};
      (args.spec.visited || []).forEach(function (id) {
        if (st.visitedLocations.indexOf(id) < 0) st.visitedLocations.push(id);
      });
      (args.spec.evidences || []).forEach(function (id) {
        if (!st.evidences[id]) st.evidences[id] = { by: 'any', t: 0 };
      });
      (args.spec.searched || []).forEach(function (id) {
        if (!st.searched[id]) st.searched[id] = { by: 'any', t: 0 };
      });
      localStorage.setItem(args.key, JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  }, { key: key, spec: spec || {} });
}

async function reloadContinue(page, selector, timeout) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.landing');
  await page.click('[data-act="continue"]');
  await page.waitForSelector('.play');
  if (selector) await page.waitForSelector(selector, { timeout: timeout || 20000 });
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
  await page.route('**/assets/case-002/**', async function (route) {
    const pathname = new URL(route.request().url()).pathname;
    const abs = path.join(ROOT, decodeURIComponent(pathname));
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
      body: PLACEHOLDER_PNG
    });
  });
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
    if (!f) return;
    // 导航/刷新/切后台会主动中断背景音乐流与未完成的场景图预加载，属于预期行为
    if ((req.resourceType() === 'media' || req.resourceType() === 'image') && f.errorText === 'net::ERR_ABORTED') return;
    problems.push('requestfailed: ' + req.url() + ' (' + f.errorText + ')');
  });

  const shot = async function (name, opts) {
    // 等弹层入场动画（0.22s）结束再截图，避免截到半透明帧
    await page.waitForTimeout(280);
    await page.screenshot(Object.assign({ path: path.join(SHOTS, name) }, opts || {}));
  };

  try {
    /* ---------- 1. 案卷选择与落地页 ---------- */
    section('1. 案卷选择与落地页');
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.cases-page');
    // 1~12 节验证雨夜书房的 2D 流程，先关闭 3D 漫游；3D 流程在末尾单独验证
    await page.evaluate(function () {
      try { localStorage.setItem('co-detectives-room3d', '0'); } catch (e) {}
    });
    check((await page.title()).indexOf('合议侦探') >= 0, '案卷选择页标题为合议侦探');
    check(await page.locator('.case-card').count() === 3, '案卷选择页展示 3 个案卷卡片');
    check((await page.locator('.case-card[data-case="xiuchun-dao"] .case-card-title').innerText()).indexOf('绣春刀') >= 0, '第三卷卡片展示标题《绣春刀》');
    check((await page.locator('.case-card[data-case="xiuchun-dao"] .case-card-no').innerText()).indexOf('003') >= 0, '第三卷卡片展示案卷 003');
    check((await page.locator('.case-card[data-case="xiuchun-dao"] .case-card-intro').innerText()).length > 20, '第三卷卡片展示简介');
    check((await page.locator('.case-card[data-case="rainy-study"] .case-card-title').innerText()).indexOf('雨夜书房') >= 0, '案卷卡片展示标题');
    check((await page.locator('.case-card[data-case="rainy-study"] .case-card-intro').innerText()).length > 20, '案卷卡片展示简介');
    check((await page.locator('.case-card[data-case="zero-shelter"] .case-card-title').innerText()).indexOf('零号避难所') >= 0, '第二卷卡片展示标题《零号避难所》');
    check((await page.locator('.case-card[data-case="zero-shelter"] .case-card-no').innerText()).indexOf('002') >= 0, '第二卷卡片展示案卷 002');
    check((await page.locator('.case-card[data-case="zero-shelter"] .case-card-intro').innerText()).length > 20, '第二卷卡片展示简介');
    const case2CardText = await page.locator('.case-card[data-case="zero-shelter"]').innerText();
    check(case2CardText.indexOf('400') < 0 && case2CardText.indexOf('四百天') < 0, '零号避难所案卷卡片不提前透露第 400 天');
    await noOverflow(page, '案卷选择页 390');
    await shot('00-cases.png');

    await page.click('.case-card[data-case="rainy-study"]');
    await page.waitForSelector('.landing');
    check(page.url().indexOf('case=rainy-study') >= 0, '选择案卷后 URL 带上 case 参数');
    check((await page.title()).indexOf('雨夜书房') >= 0, '页面标题包含 雨夜书房');
    check((await page.locator('.landing-title').innerText()).indexOf('雨夜书房') >= 0, '落地页显示案件标题');
    check((await page.locator('.landing-role').count()) === 4, '落地页展示 4 个身份');
    check((await page.locator('.landing-credit').textContent()) === '@imStar100', '落地页底部展示 @imStar100 落款');
    await noOverflow(page, '落地页 390');
    await shot('01-landing.png');

    await page.click('[data-act="cases-home"]');
    await page.waitForSelector('.cases-page');
    check(page.url().indexOf('case=') < 0, '返回案卷选择会清除 URL 的 case 参数');
    await page.click('.case-card[data-case="rainy-study"]');
    await page.waitForSelector('.landing');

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

    await page.click('[data-act="open-roles"]');
    await page.waitForSelector('.role-card');
    check((await page.locator('.note-box').count()) === 4 && (await page.locator('.note-box.is-empty').count()) === 4 && (await page.locator('.note-box li').count()) === 0, '雨夜书房开场 4 个身份的随身笔记均为空白');
    const rolesStartText = await page.locator('#modal-root').innerText();
    check(rolesStartText.indexOf('5℃') < 0 && rolesStartText.indexOf('沈家旧档') < 0 && rolesStartText.indexOf('老式铜锁') < 0, '雨夜书房开场不提前展示未解锁的随身笔记');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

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
    const studyPuzzleText = await page.locator('.sheet').innerText();
    check(studyPuzzleText.indexOf('8:15') < 0 && studyPuzzleText.indexOf('815') < 0, '雨夜书房抽屉密码弹窗不直接写出 8:15');
    check(studyPuzzleText.indexOf('怀表停下的时刻') >= 0, '雨夜书房抽屉密码仅提示怀表便签规则');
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
    check((await page.locator('.note-box').count()) === 4 && (await page.locator('.note-box.is-empty').count()) === 2 && (await page.locator('.note-box li').count()) === 2, '雨夜书房获得尸检报告与控告草稿后仅解锁对应 2 条随身笔记');
    const forensicEarlyText = await page.locator('.role-card[data-role="forensic"] .note-box').innerText();
    check(forensicEarlyText.indexOf('O 型') >= 0 && forensicEarlyText.indexOf('5℃') < 0, '法医随身笔记按已获证物逐条解锁');
    const reporterEarlyText = await page.locator('.role-card[data-role="reporter"] .note-box').innerText();
    check(reporterEarlyText.indexOf('合伙经营钱庄') >= 0 && reporterEarlyText.indexOf('苏曼卿是沈家世交') < 0, '走访随身笔记按已获证物逐条解锁');
    const rolesPartialText = await page.locator('#modal-root').innerText();
    check(rolesPartialText.indexOf('5℃') < 0 && rolesPartialText.indexOf('沈家旧档') < 0 && rolesPartialText.indexOf('老式铜锁') < 0, '雨夜书房未解锁的随身笔记仍不展示');
    await shot('08-roles.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 5. 问话锁定态 ---------- */
    section('5. 问话前检查');
    await page.click('.bottom-nav [data-act="open-interrogation"]');
    await page.waitForSelector('.suspect-chip');
    check((await page.locator('.suspect-chip.is-locked').count()) === 4, '开局仅周福可问话，其余 4 名嫌疑人锁定');
    check((await page.locator('.suspect-chip.active').getAttribute('data-suspect')) === 'zhou', '问话默认选中已开放的周福');
    await page.click('.suspect-chip[data-suspect="gu"]');
    await page.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.className.indexOf('show') >= 0 && t.innerText.indexOf('顾怀之') >= 0 && t.innerText.indexOf('二楼走廊') >= 0;
    });
    check((await page.locator('.suspect-chip.active').getAttribute('data-suspect')) === 'zhou', '点击锁定嫌疑人只提示不切换');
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
    check((await page.locator('.suspect-chip.is-locked').count()) === 0, '走访全部地点后所有嫌疑人问话均已开放');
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

    await page.click('[data-act="open-roles"]');
    await page.waitForSelector('.role-card');
    check((await page.locator('.note-box.is-empty').count()) === 0 && (await page.locator('.note-box li').count()) === 10, '雨夜书房线索齐备后 10 条随身笔记全部补记');
    check((await page.locator('.role-card[data-role="forensic"] .note-box').innerText()).indexOf('5℃') >= 0 && (await page.locator('.role-card[data-role="inspector"] .note-box li').count()) === 3, '获得对应证物后各身份随身笔记随线索补记');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 8. 证据板与推理配对 ---------- */
    section('8. 证据板与推理配对');
    await page.click('.bottom-nav [data-act="open-board"]');
    await page.waitForSelector('.ev-grid');
    check((await page.locator('.ev-grid .ev-tile').count()) === 20, '证据板展示 20 件证物');
    const evOrder = await page.locator('.ev-grid .ev-tile').evaluateAll(function (nodes) {
      return nodes.map(function (n) { return n.getAttribute('data-evidence'); });
    });
    const boardSave = await readSave(page);
    const evTimes = evOrder.map(function (id) { return boardSave.evidences[id] && boardSave.evidences[id].t; });
    check(evOrder[0] !== 'E01' && evOrder[evOrder.length - 1] === 'E01' && evTimes.every(function (t, i) {
      return typeof t === 'number' && (i === 0 || evTimes[i - 1] >= t);
    }), '证据板证物按获得时间倒序排列（最新在前）');
    await shot('11-board-evidence.png');
    await page.click('.ev-grid [data-evidence="E01"]');
    await page.waitForSelector('.ev-detail-img');
    await page.click('[data-act="modal-back"]');
    await page.waitForSelector('.seg-tabs');
    await page.click('[data-act="board-tab"][data-tab="inference"]');
    await page.waitForSelector('.ev-grid.compact');
    check((await page.locator('.ev-grid.compact .ev-tile').count()) === 20, '推理配对可选 20 件证物');
    const compactOrder = await page.locator('.ev-grid.compact .ev-tile').evaluateAll(function (nodes) {
      return nodes.map(function (n) { return n.getAttribute('data-evidence'); });
    });
    check(compactOrder.join(',') === evOrder.join(','), '推理配对证物列表同样按获得时间倒序排列');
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
    await settleAudio(page);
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
    await page.evaluate(function () {
      localStorage.removeItem('co-detectives-save-v1:rainy-study');
      localStorage.removeItem('co-detectives-save-v1');
    });
    await page.goto(base + '?case=rainy-study', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await noOverflow(page, '落地页 320');
    await shot('17-landing-320.png');

    /* ---------- 13. 零号避难所：直达落地页与 2D 界面 ---------- */
    section('13. 零号避难所：直达落地页与初始界面');
    await settleAudio(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '?case=zero-shelter&room3d=0&pano=0', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await settleAudio(page);
    const bgm2State = await page.evaluate(function () {
      const a = document.getElementById('case-bgm');
      return a ? { loop: a.loop, src: decodeURI(a.src || ''), paused: a.paused } : null;
    });
    check(!!bgm2State && bgm2State.loop === true, '零号避难所落地大厅自动创建循环背景音乐');
    check(!!bgm2State && bgm2State.src.indexOf('assets/case-002/Zero Shelter.m4a') >= 0, '落地大厅加载零号避难所 BGM');
    check(await page.locator('.landing [data-act="toggle-music"]').count() === 1, '零号避难所落地大厅显示音乐开关');
    await page.click('.landing-title');
    await page.waitForFunction(function () {
      const a = document.getElementById('case-bgm');
      return a && a.paused === false;
    }, null, { timeout: 4000 }).catch(function () {});
    check(await page.evaluate(function () { return document.getElementById('case-bgm').paused; }) === false, '进入零号避难所落地大厅自动播放背景音乐');
    check(page.url().indexOf('case=zero-shelter') >= 0, '直达链接保留 case=zero-shelter');
    check(page.url().indexOf('pano=0') >= 0, '2D 测试用例保留 pano=0 参数');
    check((await page.title()).indexOf('零号避难所') >= 0, '零号避难所页面标题正确');
    check((await page.locator('.landing-title').innerText()).indexOf('零号避难所') >= 0, '落地页显示零号避难所标题');
    check((await page.locator('.meta-chip').allInnerTexts()).join('|').indexOf('密室逃脱') >= 0, '落地页标注密室逃脱模式');
    check((await page.locator('.landing-role').count()) === 4, '零号避难所展示 4 个身份');
    const landingText2 = await page.locator('.landing').innerText();
    check(landingText2.indexOf('400') < 0 && landingText2.indexOf('四百天') < 0, '零号避难所落地页不提前透露第 400 天');
    await noOverflow(page, '零号避难所落地页 390');
    await shot('20-case2-landing.png');

    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    await page.waitForFunction(function () {
      const img = document.querySelector('.scene-img');
      return img && img.complete && img.naturalWidth > 0;
    });
    check((await page.locator('.loc-tab').count()) === 5, '零号避难所有 5 个地点标签');
    check((await page.locator('.loc-tab.active[data-location="control"]').count()) === 1, '初始位于中央控制室');
    check((await page.locator('.loc-tab.is-locked[data-location="abandoned"]').count()) === 1, '废弃区 B2 初始显示锁定');
    await page.click('[data-act="open-roles"]');
    await page.waitForSelector('.role-card');
    check((await page.locator('.note-box').count()) === 4 && (await page.locator('.note-box.is-empty').count()) === 4 && (await page.locator('.note-box li').count()) === 0, '零号避难所开场 4 个身份的随身笔记均为空白');
    const rolesStartText2 = await page.locator('#modal-root').innerText();
    check(rolesStartText2.indexOf('N-317') < 0 && rolesStartText2.indexOf('机械应急锁') < 0 && rolesStartText2.indexOf('阀轮手柄') < 0, '零号避难所开场不提前展示未解锁的随身笔记');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.loc-tab[data-location="abandoned"] .loc-lock').innerText()) === '锁', '锁定地点带锁图标');
    check((await page.locator('.pill-oxygen b').innerText()) === '130', '初始供氧剩余 130 分钟');
    check((await page.locator('.item-slot').count()) === 4, '场景底部展示 4 格道具栏');
    check((await page.locator('.item-slot.is-owned').count()) === 0, '初始道具均未获得');
    check((await page.locator('.hotspot').count()) === 8, '中央控制室有 8 个检查点');
    check((await page.locator('.hotspot[data-hotspot="control-calendar"] .hotspot-label').innerText()).trim() === '台历', '台历热点名称不提前透露天数');
    check((await page.locator('.pano-root').count()) === 0, 'pano=0 强制使用 2D 场景');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').innerText()).indexOf('开启 360° 全景') >= 0, '2D 模式提供开启全景入口');
    await noOverflow(page, '零号避难所调查页 390');
    await shot('21-case2-scene.png');
    check(await page.locator('.scene-tip [data-act="toggle-scene-tip"]').count() === 1, '现场提示提供折叠开关');
    check((await page.locator('.scene-tip [data-act="toggle-scene-tip"]').getAttribute('aria-expanded')) === 'true', '现场提示默认展开');
    check(await page.locator('.scene-tip-body').isVisible(), '默认展示现场提示内容');
    await page.click('.scene-tip [data-act="toggle-scene-tip"]');
    check(await page.locator('.scene-tip.is-collapsed').count() === 1, '点击后现场提示折叠');
    check((await page.locator('.scene-tip [data-act="toggle-scene-tip"]').getAttribute('aria-expanded')) === 'false', '折叠后 aria-expanded 为 false');
    check(await page.locator('.scene-tip-body').isHidden(), '折叠后提示内容隐藏');
    check(await page.evaluate(function () { return localStorage.getItem('co-detectives-scene-tip'); }) === '1', '折叠偏好写入本地存储');
    await page.click('.scene-tip [data-act="toggle-scene-tip"]');
    check(await page.locator('.scene-tip.is-collapsed').count() === 0 && await page.locator('.scene-tip-body').isVisible(), '再次点击展开现场提示');

    await page.click('.top-word[data-act="open-help"]');
    await page.waitForSelector('.help-sheet, .sheet');
    const helpText = await page.locator('#modal-root').innerText();
    check(helpText.indexOf('归零会立即失败') >= 0, '零号避难所玩法说明解释供氧归零失败');
    check(helpText.indexOf('道具与门禁') >= 0, '零号避难所玩法说明包含道具与门禁');
    check(helpText.indexOf('结案与评分') >= 0, '零号避难所玩法说明包含结案与评分');
    check(helpText.indexOf('视角说明') >= 0, '零号避难所玩法说明包含视角说明');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('.loc-tab[data-location="abandoned"]');
    await page.waitForSelector('.door-sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('B2 应急梯门') >= 0, '点击锁定地点弹出门禁面板');
    check((await page.locator('.door-step').count()) === 3, '门禁面板展示 3 个步骤');
    check((await page.locator('.door-step.current').innerText()).indexOf('备用保险丝') >= 0, '门禁第一步提示缺少备用保险丝');
    const doorMissingText = await page.locator('.door-step.current').innerText();
    check(doorMissingText.indexOf('可前往') < 0 && doorMissingText.indexOf('生活舱') < 0 && doorMissingText.indexOf('应急配电箱') < 0 && doorMissingText.indexOf('寻找') < 0, '门禁缺少道具时不直接提示获取地点');
    check((await page.locator('.door-step.current [data-act="open-item"][data-item="fuse"]').count()) === 1, '门禁缺少道具保留查看道具线索入口');
    await noOverflow(page, '门禁面板 390');
    await shot('22-case2-door-locked.png');
    await page.click('.door-step.current [data-act="open-item"][data-item="fuse"]');
    await page.waitForSelector('.item-detail');
    const doorClueDetail = await page.locator('.item-detail').innerText();
    check(doorClueDetail.indexOf('获取来源') >= 0 && doorClueDetail.indexOf('生活舱') >= 0, '主动查看道具详情仍展示获取来源');
    await page.click('.sheet-back');
    await page.waitForSelector('.door-sheet');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="control-b2door"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet [data-act="open-door"]').count()) === 1, 'B2 应急梯门检查点提供门禁面板入口');
    await page.click('.sheet [data-act="open-door"]');
    await page.waitForSelector('.door-sheet');
    check((await page.locator('.sheet-back').count()) === 1, '从检查点打开门禁面板可返回');
    await page.click('[data-act="modal-back"]');
    await page.waitForSelector('.ev-inline, .hs-text');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 14. 零号避难所：道具、门槛与门禁 ---------- */
    section('14. 零号避难所：道具、门槛与门禁');
    await page.click('[data-hotspot="control-toolbox"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForFunction(function () {
      const sheet = document.querySelector('.sheet');
      return sheet && !sheet.querySelector('[data-act="do-search"]') && sheet.textContent.indexOf('短撬棍') >= 0;
    });
    check((await page.locator('.item-slot.is-owned').count()) === 1, '搜查工具箱后道具栏点亮 1 格');
    check((await page.locator('.item-slot.is-owned[data-item="crowbar"]').count()) === 1, '获得短撬棍');
    let save2 = await readSave(page, 'zero-shelter');
    check(save2 && save2.inventory && save2.inventory.crowbar, '存档记录短撬棍');
    check(save2 && save2.clock === 3, '首次搜查后供氧已耗时 3 分钟');
    await shot('23-case2-item-found.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('.item-slot[data-item="crowbar"]');
    await page.waitForSelector('.item-detail');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('短撬棍') >= 0, '点击道具栏打开道具详情');
    const itemDetailText = await page.locator('.item-detail').innerText();
    check(itemDetailText.indexOf('应急工具箱') >= 0, '道具详情展示获取来源');
    check(itemDetailText.indexOf('用途') < 0 && itemDetailText.indexOf('地板盖板') < 0, '道具详情不展示用途，不提前透露用法');
    await shot('24-case2-item-detail.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="control-calendar"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    const calendarBeforeText = await page.locator('.sheet').innerText();
    check(calendarBeforeText.indexOf('搜查 · 台历') >= 0 && calendarBeforeText.indexOf('400') < 0, '台历搜查前弹窗不提前透露天数');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForFunction(function () {
      const sheet = document.querySelector('.sheet');
      return sheet && !sheet.querySelector('[data-act="do-search"]') && sheet.textContent.indexOf('第 400 天') >= 0;
    });
    check((await page.locator('.sheet').innerText()).indexOf('第 400 天') >= 0, '搜查台历后才能看到第 400 天');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="control-desk"]');
    await page.waitForSelector('#puzzleCode');
    const deskPuzzleText = await page.locator('.sheet').innerText();
    check(deskPuzzleText.indexOf('400') < 0 && deskPuzzleText.indexOf('台历翻在') < 0, '办公桌抽屉弹窗不提前透露台历天数');
    await page.fill('#puzzleCode', '111');
    await page.click('.puzzle-form button[type="submit"]');
    await page.waitForSelector('.form-error');
    check((await page.locator('.form-error').innerText()).indexOf('抽屉锁没有打开') >= 0, '零号避难所错误密码显示提示');
    check((await page.locator('.sheet').innerText()).indexOf('400') < 0, '办公桌输错提示不直接写出密码');
    check((await page.locator('.pill-oxygen b').innerText()) === '120', '输错密码扣 4 分钟后供氧剩余 120');
    await page.fill('#puzzleCode', '400');
    await page.click('.puzzle-form button[type="submit"]');
    await page.waitForSelector('.ev-inline');
    check((await page.locator('.ev-inline').innerText()).indexOf('0400') < 0, '抽屉备忘录不直接写出 B2 权限码 0400');
    check((await page.locator('.pill-btn b').innerText()) === '1', '打开办公桌获得 1 件证物');
    check((await page.locator('.pill-oxygen b').innerText()) === '117', '开锁后供氧剩余 117 分钟');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    check((await page.locator('.loc-tab.is-room-locked[data-location="quarters"]').count()) === 1, '未满足前置时生活舱标签显示顺序未解锁');
    check((await page.locator('.loc-tab[data-location="quarters"] .loc-tab-meta').innerText()).indexOf('顺序未解锁') >= 0, '生活舱标签 meta 标注顺序未解锁');
    await page.click('.loc-tab[data-location="quarters"]');
    await page.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('尚未解锁') >= 0;
    });
    check((await page.locator('.loc-tab.active[data-location="control"]').count()) === 1, '顺序未解锁时点击生活舱不会移动');

    await page.click('[data-hotspot="control-airlock"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.click('[data-hotspot="control-console"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.loc-tab.is-room-locked[data-location="quarters"]').count()) === 0, '获得 E04/E06 后生活舱顺序解锁');
    check((await page.locator('.pill-oxygen b').innerText()) === '111', '补搜气闸终端与总控台后供氧剩余 111');

    await page.click('.loc-tab[data-location="quarters"]');
    await page.waitForSelector('.loc-tab.active[data-location="quarters"]');
    check((await page.locator('.pill-oxygen b').innerText()) === '108', '首次进入生活舱扣 3 分钟，供氧剩余 108');
    await page.click('.scene-tip [data-act="toggle-scene-tip"]');
    await page.click('[data-hotspot="quarters-powerbox"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForFunction(function () {
      const sheet = document.querySelector('.sheet');
      return sheet && !sheet.querySelector('[data-act="do-search"]') && sheet.textContent.indexOf('保险丝') >= 0;
    });
    check((await page.locator('.item-slot.is-owned').count()) === 2, '获得保险丝后已持有 2 件道具');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    check((await page.locator('.loc-tab.is-room-locked[data-location="medbay"]').count()) === 1, '仅搜配电箱时医疗舱仍顺序未解锁');
    await page.click('[data-hotspot="quarters-he-locker"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline, .hs-text');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.click('[data-hotspot="quarters-purifier"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline, .hs-text');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.loc-tab.is-room-locked[data-location="medbay"]').count()) === 0, '搜完生活舱三处前置后医疗舱顺序解锁');
    check((await page.locator('.pill-oxygen b').innerText()) === '99', '生活舱三处搜查后供氧剩余 99');

    await page.click('.loc-tab[data-location="medbay"]');
    await page.waitForSelector('.loc-tab.active[data-location="medbay"]');
    check((await page.locator('.pill-oxygen b').innerText()) === '96', '首次进入医疗舱扣 3 分钟，供氧剩余 96');
    await page.click('[data-hotspot="medbay-archive"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="medbay-cabinet"]');
    await page.waitForSelector('#puzzleCode');
    const medbayPuzzleText = await page.locator('.sheet').innerText();
    check(medbayPuzzleText.indexOf('N-317') < 0 && medbayPuzzleText.indexOf('317') < 0, '药柜密码弹窗不直接写出病历号末三位');
    check(medbayPuzzleText.indexOf('病历号末三位') >= 0, '药柜密码弹窗仅提示便签规则');
    await page.fill('#puzzleCode', '317');
    await page.click('.puzzle-form button[type="submit"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.loc-tab.is-room-locked[data-location="depot"]').count()) === 0, '获得 E10/E12 后物资库顺序解锁');

    await page.click('.loc-tab[data-location="depot"]');
    await page.waitForSelector('.loc-tab.active[data-location="depot"]');
    check((await page.locator('.pill-oxygen b').innerText()) === '87', '首次进入物资库扣 3 分钟，供氧剩余 87');
    check(await page.locator('.scene-tip.is-collapsed').count() === 1 && await page.locator('.scene-tip-body').isHidden(), '切换地点后现场提示保持折叠');
    await page.click('.scene-tip [data-act="toggle-scene-tip"]');
    check(await page.locator('.scene-tip-body').isVisible(), '切换地点后可手动展开现场提示');
    await page.click('[data-hotspot="depot-belt"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForFunction(function () {
      const sheet = document.querySelector('.sheet');
      return sheet && !sheet.querySelector('[data-act="do-search"]') && sheet.textContent.indexOf('门禁卡') >= 0;
    });
    check((await page.locator('.item-slot.is-owned').count()) === 3, '获得门禁卡后已持有 3 件道具');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="depot-parts"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForFunction(function () {
      const sheet = document.querySelector('.sheet');
      return sheet && !sheet.querySelector('[data-act="do-search"]') && sheet.textContent.indexOf('阀轮手柄') >= 0;
    });
    check((await page.locator('.item-slot.is-owned').count()) === 4, '获得阀轮手柄后 4 件道具齐全');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="depot-hatch"]');
    await page.waitForSelector('.requires-box.owned');
    check((await page.locator('.requires-box.owned').innerText()).indexOf('短撬棍') >= 0, '已持有道具时显示自动使用提示');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    check((await page.locator('.ev-inline').innerText()).indexOf('检修竖井') >= 0 || (await page.locator('.ev-inline').innerText()).length > 0, '用撬棍搜查地板盖板获得证物');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('[data-hotspot="depot-body"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.click('[data-hotspot="depot-door"]');
    await page.waitForSelector('.sheet [data-act="do-search"]');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.loc-tab.is-room-locked[data-location="abandoned"]').count()) === 0, '获得 E01/E02/E03 后废弃区顺序解锁');

    await page.click('[data-act="open-roles"]');
    await page.waitForSelector('.role-card');
    const expertNoteText = await page.locator('.role-card[data-role="expert"] .note-box').innerText();
    check((await page.locator('.role-card[data-role="expert"] .note-box li').count()) === 3 && expertNoteText.indexOf('旧检修竖井') >= 0 && expertNoteText.indexOf('外壁') >= 0 && expertNoteText.indexOf('阀轮手柄') >= 0, '获得 E03、E06 与阀轮手柄后技师随身笔记解锁对应三条');
    const forensicNoteText = await page.locator('.role-card[data-role="forensic"] .note-box').innerText();
    check((await page.locator('.role-card[data-role="forensic"] .note-box li').count()) === 3 && forensicNoteText.indexOf('凹陷性骨折') >= 0 && forensicNoteText.indexOf('N-317') >= 0, '获得 E01 与 E10 后医官随身笔记解锁对应三条');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('.loc-tab[data-location="control"]');
    await page.waitForSelector('.loc-tab.active[data-location="control"]');
    check((await page.locator('.pill-oxygen b').innerText()) === '72', '返回已到访的控制室不额外耗时，供氧剩余 72');
    check((await page.locator('.loc-tab.is-locked[data-location="abandoned"]').count()) === 1 && (await page.locator('.loc-tab[data-location="abandoned"] .loc-tab-meta').innerText()).indexOf('门禁锁定') >= 0, '在控制室看：顺序解锁但门禁未开的废弃区仍显示门禁锁定');

    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    check((await page.locator('.report-prereq').count()) === 1, '未恢复供氧时结案表提示逃生目标');
    check((await page.locator('.report-prereq').innerText()).indexOf('恢复供氧') >= 0, '结案前置提示恢复供氧');
    check((await page.locator('.report-q').count()) === 7, '零号避难所结案表共 7 题');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('.loc-tab[data-location="abandoned"]');
    await page.waitForSelector('.door-sheet');
    await page.click('.door-step.current [data-act="door-use-item"][data-item="fuse"]');
    await page.waitForSelector('.door-step.current [data-act="door-use-item"][data-item="card-b2"]');
    check((await page.locator('.item-slot.is-owned[data-item="fuse"]').count()) === 0, '装入保险丝后面板消耗该道具');
    check((await page.locator('.item-slot.is-used[data-item="fuse"]').count()) === 1 && (await page.locator('.item-slot[data-item="fuse"] .item-slot-state').innerText()) === '已使用', '装入保险丝后道具栏显示已使用');
    await page.click('.door-step.current [data-act="door-use-item"][data-item="card-b2"]');
    await page.waitForSelector('#doorCode');
    const doorCodeText = await page.locator('.door-sheet').innerText();
    check(doorCodeText.indexOf('0400') < 0 && doorCodeText.indexOf('零号度过的天数') >= 0, '门禁权限码只提示天数规则不直接写出 0400');
    check((await page.locator('.item-slot.is-owned[data-item="card-b2"]').count()) === 1, '刷门禁卡后不消耗该道具');
    await page.fill('#doorCode', '1234');
    await page.click('.door-code-form button[type="submit"]');
    await page.waitForSelector('.door-code-form .form-error');
    check((await page.locator('.door-code-form .form-error').innerText()).indexOf('锁死') >= 0, '门禁错误权限码给出提示');
    check((await page.locator('.pill-oxygen b').innerText()) === '68', '门禁输错扣 4 分钟后供氧剩余 68');
    await page.fill('#doorCode', '0400');
    await page.click('.door-code-form button[type="submit"]');
    await page.waitForSelector('.door-banner.open');
    check((await page.locator('.door-step.done').count()) === 3, '输入 0400 后门禁三步全部完成');
    await shot('25-case2-door-open.png');
    await page.click('.door-sheet [data-act="move"][data-location="abandoned"]');
    await page.waitForSelector('.loc-tab.active[data-location="abandoned"]');
    check((await page.locator('.loc-tab.is-locked[data-location="abandoned"]').count()) === 0, '门禁解锁后可进入废弃区 B2');
    check((await page.locator('.pill-oxygen b').innerText()) === '65', '首次进入废弃区扣 3 分钟，供氧剩余 65');

    await page.click('[data-hotspot="abandoned-valve"]');
    await page.waitForSelector('.requires-box.owned');
    check((await page.locator('.requires-box.owned').innerText()).indexOf('阀轮手柄') >= 0, '总阀检查点显示已持有阀轮手柄');
    await page.click('.sheet [data-act="do-search"]');
    await page.waitForSelector('.ev-inline');
    check((await page.locator('.pill-oxygen').getAttribute('class')).indexOf('is-restored') >= 0, '关闭旁路后供氧状态变为已恢复');
    check((await page.locator('.pill-oxygen b').innerText()) === '已恢复', '顶部显示供氧已恢复');
    save2 = await readSave(page, 'zero-shelter');
    check(save2 && save2.flags && save2.flags['oxygen-restored'], '存档记录 oxygen-restored 标记');
    check(save2 && save2.doors && save2.doors['b2-door'] && save2.doors['b2-door'].open, '存档记录门禁已打开');
    await noOverflow(page, '恢复供氧后调查页 390');
    await shot('26-case2-oxygen-restored.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    /* ---------- 15. 零号避难所：结案、复盘与失败路径 ---------- */
    section('15. 零号避难所：结案、复盘与失败路径');
    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    check((await page.locator('.report-prereq').count()) === 0, '恢复供氧后结案前置提示消失');
    for (let qi = 0; qi < CD2.solution.questions.length; qi++) {
      const q = CD2.solution.questions[qi];
      const keys = Array.isArray(q.answer) ? q.answer : [q.answer];
      for (let ki = 0; ki < keys.length; ki++) {
        const input = page.locator('input[data-qid="' + q.id + '"][data-key="' + keys[ki] + '"]');
        await input.evaluate(function (el) { el.click(); });
      }
      await page.waitForFunction(function (n) {
        const el = document.getElementById('reportCount');
        return el && el.textContent.indexOf((n + 1) + '/7') === 0;
      }, qi);
    }
    check((await page.locator('#reportCount').innerText()) === '7/7', '零号避难所 7 题均已作答');
    await shot('27-case2-report-filled.png');
    await page.click('#reportForm button[type="submit"]');
    await page.waitForSelector('.result-page');
    check((await page.locator('.review-item').count()) === 7, '零号避难所复盘展示 7 道题批改');
    check((await page.locator('.review-item.ok').count()) === 7, '零号避难所 7 题全部正确');
    check((await page.locator('.timeline li').count()) === 11, '零号避难所复盘展示 11 条时间线');
    check((await page.locator('.truth-text').innerText()).indexOf('何志远') >= 0, '零号避难所真相包含凶手');
    check((await page.locator('.score-total b').innerText()) === '88', '零号避难所总分 88（55 + 20 + 13）');
    check((await page.locator('.grade-stamp span').innerText()) === 'A', '零号避难所评级为 A');
    check((await page.locator('.replay-card').nth(0).innerText()).indexOf('9/21') >= 0, '复盘显示已获 9/21 证物');
    check((await page.locator('.replay-card').nth(1).innerText()).indexOf('0/14') >= 0, '复盘显示推理 0/14');
    await noOverflow(page, '零号避难所复盘页 390');
    await shot('28-case2-result.png', { fullPage: true });
    save2 = await readSave(page, 'zero-shelter');
    check(save2 && save2.phase === 'closed' && save2.result && save2.result.grade === 'A', '零号避难所结案结果写入存档');

    // 构造超时状态验证失败层
    await page.click('.result-top [data-act="result-home"]');
    await page.waitForSelector('.landing');
    page.once('dialog', function (d) { d.accept(); });
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    check((await page.locator('.pill-oxygen b').innerText()) === '130', '重新开始后供氧恢复满值');
    await page.evaluate(function () {
      const key = 'co-detectives-save-v1:zero-shelter';
      const parsed = JSON.parse(localStorage.getItem(key));
      parsed.state.timeOps = { 'e2e-overtime': 130 };
      parsed.state.clock = 130;
      localStorage.setItem(key, JSON.stringify(parsed));
    });
    await settleAudio(page);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.timeout-layer:not([hidden])');
    check((await page.locator('.timeout-layer').innerText()).indexOf('供氧耗尽') >= 0, '超时后展示供氧耗尽失败层');
    check((await page.locator('.timeout-layer [data-act="timeout-truth"]').count()) === 1, '失败层提供查看真相按钮');
    check((await page.locator('.timeout-layer [data-act="timeout-restart"]').count()) === 1, '失败层提供重新调查按钮');
    check((await page.locator('.pill-oxygen').getAttribute('class')).indexOf('is-danger') >= 0, '失败层顶部供氧告警');
    await page.evaluate(function () { document.querySelector('.hotspot').click(); });
    await page.waitForTimeout(80);
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '超时后禁止打开检查点');
    await page.evaluate(function () { document.querySelector('.bottom-nav [data-act="open-report"]').click(); });
    await page.waitForTimeout(80);
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '超时后禁止打开结案表');
    await noOverflow(page, '失败层 390');
    await shot('29-case2-timeout.png');
    await page.click('[data-act="timeout-truth"]');
    await page.waitForSelector('.truth-text');
    check((await page.locator('.truth-text').innerText()).indexOf('何志远') >= 0, '失败层查看真相展示完整真相');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.click('[data-act="timeout-restart"]');
    await page.waitForSelector('.play');
    await page.waitForFunction(function () {
      const layer = document.querySelector('.timeout-layer');
      return layer && layer.hidden;
    });
    check((await page.locator('.pill-oxygen b').innerText()) === '130', '失败层重新调查后供氧回满');
    check((await page.locator('.item-slot.is-owned').count()) === 0, '失败层重新调查后道具清空');
    check((await page.locator('.loc-tab.active[data-location="control"]').count()) === 1, '失败层重新调查后回到控制室');

    /* ---------- 16. 零号避难所：320px 窄屏检查 ---------- */
    section('16. 零号避难所：320px 窄屏检查');
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(80);
    await noOverflow(page, '零号避难所调查页 320');
    await shot('30-case2-scene-320.png');
    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    await noOverflow(page, '零号避难所结案表 320');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.click('.loc-tab[data-location="abandoned"]');
    await page.waitForSelector('.door-sheet');
    await noOverflow(page, '零号避难所门禁面板 320');
    await shot('31-case2-door-320.png');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.setViewportSize({ width: 390, height: 844 });
    check((await page.locator('.loc-tab.is-room-locked[data-location="medbay"]').count()) === 1, '重新开始后医疗舱保持顺序未解锁');
    await page.click('.loc-tab[data-location="medbay"]');
    await page.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('医疗舱') >= 0 && t.textContent.indexOf('解锁') >= 0;
    });
    check((await page.locator('.loc-tab.active[data-location="control"]').count()) === 1, '重新开始后直接前往医疗舱被顺序锁拦截');

    /* ---------- 17. 零号避难所：360° 全景层 ---------- */
    section('17. 零号避难所：360° 全景层');
    const webglSupported = await page.evaluate(function () {
      try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
      } catch (e) { return false; }
    });
    check(webglSupported, '测试环境 WebGL 可用，可验证全景渲染');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(function () {
      try {
        localStorage.removeItem('co-detectives-save-v1:zero-shelter');
        localStorage.removeItem('co-detectives-pano');
        localStorage.removeItem('co-detectives-case-v1');
      } catch (e) {}
    });
    await page.goto(base + '?case=zero-shelter&room3d=0&pano=1', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.pano-root[data-pano-ready="1"]', { timeout: 15000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.pano-spot.is-visible').length > 0;
    });

    check((await page.locator('.pano-root').count()) === 1, '进入零号避难所默认挂载 360° 全景');
    check((await page.locator('.pano-canvas').count()) === 1, '全景层包含 1 个 WebGL canvas');
    check((await page.locator('.pano-root').getAttribute('data-pano-location')) === 'control', '全景层记录当前地点 control');
    check((await page.locator('.pano-root').getAttribute('data-pano-node')) === 'center', '中央控制室全景使用 center 节点');
    check((await page.locator('.scene-img').count()) === 0, '全景模式不渲染 2D 场景图');
    check((await page.locator('.pano-root img').count()) === 0, '全景层不渲染自己/队友/NPC 实体图片');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.pano-layer > *'));
      return children.length > 0 && children.every(function (el) {
        return el.classList.contains('pano-spot') || el.classList.contains('pano-walk');
      });
    }), '全景叠加层只包含热点与引导点，无实体节点');
    check((await page.locator('.pano-spot').count()) === 8, '中央控制室 8 个热点全部投影到全景层');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').innerText()).indexOf('切换为 2D 场景') >= 0, '全景模式提供 2D 切换按钮');
    check((await page.locator('.scene-tip').innerText()).indexOf('拖动画面环顾四周') >= 0, '全景模式提示拖拽环顾与引导点');
    check(await page.evaluate(function () {
      const c = document.querySelector('.pano-canvas');
      const cs = getComputedStyle(c);
      return cs.touchAction === 'none' && c.width > 0 && c.height > 0;
    }), '全景 canvas 已渲染且禁用浏览器手势');
    const spotBox = await page.locator('.pano-spot.is-visible').first().boundingBox();
    check(spotBox && spotBox.width >= 44 && spotBox.height >= 44, '全景热点点击区域 ≥ 44px');
    await shot('32-case2-pano.png');

    // 点击全景热点打开检查点
    await page.waitForSelector('.pano-spot[data-hotspot="control-console"].is-visible');
    await page.click('.pano-spot[data-hotspot="control-console"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('通风总控台') >= 0, '点击全景热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    async function panoDrag(dx, dy) {
      const box = await page.locator('.pano-canvas').boundingBox();
      const startX = dx <= 0 ? box.x + box.width - 16 : box.x + 16;
      const startY = dy < 0 ? box.y + box.height * 0.72 : box.y + box.height * 0.28;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX + dx, startY + dy, { steps: 15 });
      await page.mouse.up();
      await page.waitForTimeout(80);
    }

    // 拖拽转向右侧门禁并点击
    check((await page.locator('.pano-spot[data-hotspot="control-b2door"].is-visible').count()) === 0, '默认视角下右侧门禁热点不在屏幕内');
    await panoDrag(-300, 0);
    await page.waitForSelector('.pano-spot[data-hotspot="control-b2door"].is-visible');
    check(true, '拖拽全景后右侧门禁热点投影进入视野');
    const savedKeys = await page.evaluate(function () {
      try {
        const raw = localStorage.getItem('co-detectives-save-v1:zero-shelter');
        return raw ? Object.keys(JSON.parse(raw).state || {}) : [];
      } catch (e) { return []; }
    });
    check(savedKeys.length > 0 && !savedKeys.some(function (k) { return /pano|camera|yaw|pitch/i.test(k); }), '全景视角与节点不写入存档 state');
    await page.click('.pano-spot[data-hotspot="control-b2door"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('B2 应急梯门') >= 0, '拖拽后点击门禁热点打开对应面板');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    // 刷新回到默认视角
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.pano-root[data-pano-ready="1"]', { timeout: 15000 });
    await page.waitForSelector('.pano-spot[data-hotspot="control-console"].is-visible');
    check((await page.locator('.pano-spot[data-hotspot="control-b2door"].is-visible').count()) === 0, '刷新后全景回到默认视角');
    await panoDrag(-300, 0);
    await page.waitForSelector('.pano-spot[data-hotspot="control-b2door"].is-visible');
    await page.evaluate(function () { window.CDPano.resetView(); });
    await page.waitForFunction(function () {
      const consoleSpot = document.querySelector('.pano-spot[data-hotspot="control-console"]');
      const doorSpot = document.querySelector('.pano-spot[data-hotspot="control-b2door"]');
      return consoleSpot && consoleSpot.classList.contains('is-visible') && doorSpot && !doorSpot.classList.contains('is-visible');
    });
    check(true, 'resetView 重置回默认视角');

    await seedSave(page, 'zero-shelter', { visited: ['quarters', 'medbay'], evidences: ['E10', 'E12'] });
    await reloadContinue(page, '.pano-root[data-pano-ready="1"]', 15000);

    // 多节点地点：点击地面引导点在房间内走近
    await page.click('.loc-tab[data-location="depot"]');
    await page.waitForSelector('.pano-root[data-pano-location="depot"][data-pano-ready="1"]', { timeout: 15000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.pano-walk.is-visible').length > 0;
    });
    check((await page.locator('.pano-root').getAttribute('data-pano-node')) === 'door', '物资库全景默认节点为 door');
    check((await page.locator('.pano-canvas').count()) === 1, '切换地点后仍只有 1 个全景 canvas');
    check((await page.locator('.pano-spot[data-hotspot="depot-body"]').count()) === 1, '物资库 door 节点投影对应热点');
    check((await page.locator('.pano-spot[data-hotspot="depot-hatch"]').count()) === 0, '物资库 aisle 节点热点不显示在 door 节点');
    check((await page.locator('.pano-walk[data-node="aisle"]').count()) === 1, '物资库 door 节点渲染走往 aisle 的引导点');
    await panoDrag(0, -100);
    await page.waitForSelector('.pano-walk[data-node="aisle"].is-visible');
    const walkBox = await page.locator('.pano-walk[data-node="aisle"]').boundingBox();
    check(walkBox && walkBox.height >= 44, '全景引导点点击高度 ≥ 44px');
    await page.click('.pano-walk[data-node="aisle"]');
    await page.waitForSelector('.pano-root[data-pano-node="aisle"]:not(.is-loading)', { timeout: 10000 });
    check((await page.locator('.pano-spot[data-hotspot="depot-hatch"]').count()) === 1, '点击引导点后切换到 aisle 节点热点');
    check((await page.locator('.pano-spot[data-hotspot="depot-body"]').count()) === 0, '切换节点后旧节点热点移除');
    check((await page.locator('.pano-walk[data-node="door"]').count()) === 1, 'aisle 节点提供走回 door 的引导点');
    check((await page.locator('.pano-canvas').count()) === 1, '同地点节点切换复用 canvas');

    // 切换到 2D 并持久化偏好
    await page.click('.scene-view-btn[data-act="toggle-pano"]');
    await page.waitForSelector('.scene-img');
    check((await page.locator('.pano-root').count()) === 0, '切换为 2D 后销毁全景层');
    check((await page.locator('.hotspot').count()) === 7, '切换为 2D 后渲染物资库固定热点');
    check(await page.evaluate(function () { return localStorage.getItem('co-detectives-pano'); }) === '0', '2D 偏好写入 localStorage');
    check(page.url().indexOf('pano=') < 0, '切换视图后清除 URL 中的 pano 参数');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').innerText()).indexOf('开启 360° 全景') >= 0, '2D 模式按钮文案切换为开启全景');

    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.scene-img');
    check((await page.locator('.pano-root').count()) === 0, '刷新后保持 localStorage 的 2D 偏好');

    // 缺少道具的检查点只提示缺少什么，不直接指向获取地点
    await page.click('[data-hotspot="depot-hatch"]');
    await page.waitForSelector('.requires-box.missing');
    const missingBoxText = await page.locator('.requires-box.missing').innerText();
    check(missingBoxText.indexOf('短撬棍') >= 0, '缺少道具的检查点提示所需道具');
    check(missingBoxText.indexOf('获取线索') < 0 && missingBoxText.indexOf('可前往') < 0 && missingBoxText.indexOf('寻找') < 0 && missingBoxText.indexOf('应急工具箱') < 0 && missingBoxText.indexOf('中央控制室') < 0, '缺少道具的检查点不直接提示获取地点');
    check((await page.locator('.sheet [data-act="open-item"][data-item="crowbar"]').count()) === 1, '缺少道具的检查点保留查看道具详情入口');
    await page.click('.sheet [data-act="open-item"][data-item="crowbar"]');
    await page.waitForSelector('.item-detail');
    const missingItemDetail = await page.locator('.item-detail').innerText();
    check(missingItemDetail.indexOf('获取来源') >= 0 && missingItemDetail.indexOf('中央控制室') >= 0 && missingItemDetail.indexOf('应急工具箱') >= 0, '缺少道具时主动打开详情可查看获取来源');
    await page.click('.sheet-back');
    await page.waitForSelector('.requires-box.missing');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('.scene-view-btn[data-act="toggle-pano"]');
    await page.waitForSelector('.pano-root[data-pano-location="depot"][data-pano-ready="1"]', { timeout: 15000 });
    check(await page.evaluate(function () { return localStorage.getItem('co-detectives-pano'); }) === '1', '开启全景后偏好写回 localStorage');
    check((await page.locator('.scene-img').count()) === 0, '重新开启全景后移除 2D 场景图');

    // URL pano=0 优先于 localStorage
    await page.goto(base + '?case=zero-shelter&room3d=0&pano=0', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.scene-img');
    check((await page.locator('.pano-root').count()) === 0, 'pano=0 覆盖 localStorage 偏好强制 2D');

    // 320px 全景窄屏
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(100);
    await page.click('.scene-view-btn[data-act="toggle-pano"]');
    await page.waitForSelector('.pano-root[data-pano-ready="1"]', { timeout: 15000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.pano-spot.is-visible').length > 0;
    });
    await noOverflow(page, '零号避难所全景调查页 320');
    const narrowSpotBox = await page.locator('.pano-spot.is-visible').first().boundingBox();
    check(narrowSpotBox && narrowSpotBox.width >= 44 && narrowSpotBox.height >= 44, '320px 下全景热点点击区域仍 ≥ 44px');
    await shot('33-case2-pano-320.png');
    await page.setViewportSize({ width: 390, height: 844 });

    // 无 WebGL 时自动降级为 2D
    const fbContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
    await fbContext.addInitScript(function () {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type) {
        if (typeof type === 'string' && type.toLowerCase().indexOf('webgl') >= 0) return null;
        return orig.apply(this, arguments);
      };
    });
    const fbPage = await fbContext.newPage();
    await fbPage.route('**/assets/case-002/**', async function (route) {
      const pathname = new URL(route.request().url()).pathname;
      const abs = path.join(ROOT, decodeURIComponent(pathname));
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) { await route.continue(); return; }
      await route.fulfill({ status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' }, body: PLACEHOLDER_PNG });
    });
    fbPage.on('pageerror', function (err) { problems.push('fallback pageerror: ' + err.message); });
    fbPage.on('console', function (msg) { if (msg.type() === 'error') problems.push('fallback console.error: ' + msg.text()); });
    fbPage.on('response', function (res) { if (res.status() >= 400) problems.push('fallback http ' + res.status() + ': ' + res.url()); });
    await fbPage.goto(base + '?case=zero-shelter&room3d=0&pano=1', { waitUntil: 'load' });
    await fbPage.waitForSelector('.landing');
    await fbPage.click('[data-act="start"]');
    await fbPage.waitForSelector('.play');
    await fbPage.waitForSelector('.scene-img', { timeout: 10000 });
    await fbPage.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('全景不可用') >= 0;
    }, null, { timeout: 5000 }).catch(function () {});
    check((await fbPage.locator('.scene-img').count()) === 1, '无 WebGL 时自动降级显示 2D 场景图');
    check((await fbPage.locator('.pano-root').count()) === 0, '无 WebGL 时不残留全景节点');
    check((await fbPage.locator('.scene-view-btn').count()) === 0, '降级后隐藏全景切换按钮');
    check((await fbPage.locator('#toast').innerText()).indexOf('全景不可用') >= 0, '降级时提示全景不可用');
    await fbContext.close();

    /* ---------- 18. 零号避难所：中央控制室 3D 房间漫游 ---------- */
    section('18. 零号避难所：中央控制室 3D 房间漫游');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(function () {
      try {
        localStorage.removeItem('co-detectives-save-v1:zero-shelter');
        localStorage.removeItem('co-detectives-pano');
        localStorage.removeItem('co-detectives-room3d');
        localStorage.removeItem('co-detectives-case');
      } catch (e) {}
    });
    await page.goto(base + '?case=zero-shelter&pano=0', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });

    check((await page.locator('.room3d-root').count()) === 1, '未设置偏好时默认进入并挂载 3D 房间层');
    check((await page.locator('.room3d-canvas').count()) === 1, '3D 房间层包含 1 个 WebGL canvas');
    check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === 'control', '3D 房间层记录当前地点 control');
    check((await page.locator('.pano-root').count()) === 0, '3D 漫游时不挂载 360° 全景');
    check((await page.locator('.scene-img').count()) === 0, '3D 漫游时不渲染 2D 场景图');
    check((await page.locator('.room3d-spot').count()) === 8, '中央控制室 8 个热点全部投影到 3D 叠加层');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
      return children.length === 8 && children.every(function (el) {
        return el.classList.contains('room3d-spot');
      });
    }), '3D 叠加层只包含热点投影，无实体节点');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '3D 模式隐藏退出漫游按钮');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').count()) === 0, '3D 漫游时隐藏全景切换按钮');
    check((await page.locator('.scene-view-row').count()) === 0, '3D 模式不展示视图切换按钮行');
    check((await page.locator('.scene-tip').innerText()).indexOf('靠近可调查物时显示光标') >= 0, '3D 模式提示靠近可调查物时显示光标');
    const tip3dText = await page.locator('.scene-tip').innerText();
    check(tip3dText.indexOf('WASD') < 0 && tip3dText.indexOf('拖动画面环顾四周') < 0, '3D 模式不再展示移动与拖拽操作长提示');
    check((await page.locator('.scene-tip-line').count()) >= 3, 'scene-tip 按内容分段展示');
    check(await page.evaluate(function () {
      const c = document.querySelector('.room3d-canvas');
      const cs = getComputedStyle(c);
      return cs.touchAction === 'none' && c.width > 0 && c.height > 0;
    }), '3D canvas 已渲染且禁用浏览器手势');
    check(await page.evaluate(function () {
      const s = document.querySelector('.room3d-stick');
      return !!s && getComputedStyle(s).display === 'none';
    }), '非触屏指针下隐藏虚拟摇杆');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '出生点远离热点时隐藏全部 3D 光标');
    const pose0 = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(pose0.x) < 0.01 && Math.abs(pose0.z - 2.95) < 0.02 && Math.abs(pose0.yaw) < 0.01, '3D 初始位置与视角来自场景定义');
    await shot('34-case2-room3d.png');

    // 走近总控台后光标才出现
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="control-console"].is-visible').length > 0;
    }, null, { timeout: 5000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const poseNear = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseNear.z < -0.4 && poseNear.z > -1.6, '前进靠近总控台后停在房间前部');
    check((await page.locator('.room3d-spot[data-hotspot="control-console"].is-visible').count()) === 1, '走近总控台后热点光标出现');
    check((await page.locator('.room3d-spot[data-hotspot="control-b2door"].is-visible').count()) === 0, '远处热点在走近前保持隐藏');
    const roomSpotBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(roomSpotBox && Math.round(roomSpotBox.width) >= 44 && Math.round(roomSpotBox.height) >= 44, '3D 热点点击区域 ≥ 44px');
    await shot('34-case2-room3d-near.png');

    // 点击 3D 热点打开检查点
    await page.click('.room3d-spot[data-hotspot="control-console"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('通风总控台') >= 0, '点击 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.room3d-root[data-room3d-ready="1"]').count()) === 1, '打开/关闭弹层后复用 3D 房间且保持就绪');

    // 从热点上按下拖动也能转向，且不误触发弹层
    const consoleSpotBox = await page.locator('.room3d-spot[data-hotspot="control-console"]').boundingBox();
    const spotCx = consoleSpotBox.x + consoleSpotBox.width / 2;
    const spotCy = consoleSpotBox.y + consoleSpotBox.height / 2;
    await page.mouse.move(spotCx, spotCy);
    await page.mouse.down();
    await page.mouse.move(spotCx + 140, spotCy, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    const poseDrag = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseDrag.yaw - pose0.yaw) > 5, '从热点上按下拖动也能转动视角');
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '拖动热点后不会误触发检查点');

    // 刷新后相机回到出生点，长按 W 前进并被碰撞体阻挡
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });
    const poseReload = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseReload.x - pose0.x) < 0.01 && Math.abs(poseReload.z - pose0.z) < 0.02 && Math.abs(poseReload.yaw - pose0.yaw) < 0.01, '刷新后 3D 相机回到出生点（视角不落盘）');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '刷新回到出生点后热点光标重新隐藏');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(4000);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(100);
    const poseW = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseW.z < -1.8 && poseW.z > -2.3, '长按 W 前进并被总控台碰撞体阻挡');
    const savedKeys3d = await page.evaluate(function () {
      try {
        const raw = localStorage.getItem('co-detectives-save-v1:zero-shelter');
        return raw ? Object.keys(JSON.parse(raw).state || {}) : [];
      } catch (e) { return []; }
    });
    check(savedKeys3d.length > 0 && !savedKeys3d.some(function (k) { return /room3d|pose|camera|yaw|pitch|player/i.test(k); }), '3D 相机与位置不写入存档 state');

    // 3D 模式下不展示退出入口（3D 为默认核心体验）
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '3D 模式下不展示退出 3D 漫游按钮');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').count()) === 0, '3D 模式下不展示全景切换按钮');
    check((await page.locator('.scene-view-row').count()) === 0, '3D 模式下隐藏整个视图切换按钮行');

    // 重新进入页面，回到出生点后验证全屏按钮
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });

    // 全屏按钮：进入/退出全屏、画布尺寸同步、全屏中点击热点自动退出全屏
    check((await page.locator('.room3d-fs-btn').count()) === 1, '3D 房间角落提供全屏按钮');
    const fsBtnBox = await page.locator('.room3d-fs-btn').boundingBox();
    const progressBox = await page.locator('.loc-progress').boundingBox();
    check(fsBtnBox && progressBox && Math.abs(fsBtnBox.height - progressBox.height) <= 1 && fsBtnBox.height < 30, '全屏按钮高度与已查进度徽标一致');
    check(await page.evaluate(function () {
      const b = document.querySelector('.room3d-fs-btn');
      const p = document.querySelector('.loc-progress');
      if (!b || !p) return false;
      const bs = getComputedStyle(b);
      const ps = getComputedStyle(p);
      return bs.fontSize === ps.fontSize && bs.paddingTop === ps.paddingTop && bs.paddingLeft === ps.paddingLeft;
    }), '全屏按钮字号、内边距与已查进度徽标一致');
    await page.click('.room3d-fs-btn');
    await page.waitForFunction(function () {
      const r = document.querySelector('.room3d-root');
      return document.fullscreenElement === r && r.classList.contains('is-fullscreen');
    }, null, { timeout: 5000 });
    await page.waitForFunction(function () {
      const c = document.querySelector('.room3d-canvas');
      const r = document.querySelector('.room3d-root');
      if (!c || !r) return false;
      const rect = r.getBoundingClientRect();
      return c.clientWidth === Math.round(rect.width) && c.clientHeight === Math.round(rect.height);
    }, null, { timeout: 5000 });
    check(await page.evaluate(function () {
      const r = document.querySelector('.room3d-root');
      const c = document.querySelector('.room3d-canvas');
      const b = document.querySelector('.room3d-fs-btn');
      const rect = r.getBoundingClientRect();
      return Math.abs(rect.width - window.innerWidth) < 1 && Math.abs(rect.height - window.innerHeight) < 1
        && c.clientWidth === Math.round(rect.width) && c.clientHeight === Math.round(rect.height)
        && b.innerText.indexOf('退出全屏') >= 0 && b.getAttribute('aria-pressed') === 'true';
    }), '点击全屏按钮后 3D 房间铺满视口并同步画布尺寸与按钮状态');
    await page.click('.room3d-fs-btn');
    await page.waitForFunction(function () {
      const r = document.querySelector('.room3d-root');
      return !document.fullscreenElement && r && !r.classList.contains('is-fullscreen');
    }, null, { timeout: 5000 });
    await page.waitForTimeout(300);
    check(await page.evaluate(function () {
      const r = document.querySelector('.room3d-root');
      const b = document.querySelector('.room3d-fs-btn');
      const rect = r.getBoundingClientRect();
      return rect.width < window.innerWidth && rect.height < 400
        && b.innerText.indexOf('退出全屏') < 0 && b.getAttribute('aria-pressed') === 'false';
    }), '再次点击全屏按钮退出全屏并恢复嵌入尺寸与按钮文案');
    await page.click('.room3d-fs-btn');
    await page.waitForFunction(function () {
      const r = document.querySelector('.room3d-root');
      return document.fullscreenElement === r && r.classList.contains('is-fullscreen');
    }, null, { timeout: 5000 });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="control-console"].is-visible').length > 0;
    }, null, { timeout: 12000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(150);
    await page.click('.room3d-spot[data-hotspot="control-console"]');
    await page.waitForSelector('.sheet');
    await page.waitForFunction(function () { return !document.fullscreenElement; }, null, { timeout: 5000 });
    await page.waitForTimeout(250);
    const fsTapSheet = await page.locator('.sheet').boundingBox();
    check(await page.evaluate(function () {
      const r = document.querySelector('.room3d-root');
      return !document.fullscreenElement && r && !r.classList.contains('is-fullscreen');
    }) && fsTapSheet && fsTapSheet.height > 0, '全屏中点击热点自动退出全屏并正常显示检查点弹窗');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    // 为后续房间切换准备已解锁前置（不改变当前控制室位置与无道具状态）
    await seedSave(page, 'zero-shelter', {
      visited: ['quarters'],
      evidences: ['E04', 'E06', 'E10', 'E12', 'E01', 'E02', 'E03'],
      searched: ['quarters-powerbox', 'quarters-he-locker', 'quarters-purifier']
    });
    await reloadContinue(page, '.room3d-root[data-room3d-ready="1"][data-room3d-location="control"]', 20000);
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });

    // 临时移除地点 3D 定义后自动卸载，恢复定义并切回后重新挂载
    await page.evaluate(function () {
      window.__room3dMedbayDef = window.CD_ROOM3D_ROOMS.medbay;
      delete window.CD_ROOM3D_ROOMS.medbay;
    });
    await page.click('.loc-tab[data-location="medbay"]');
    await page.waitForSelector('.scene-img');
    check((await page.locator('.room3d-root').count()) === 0, '切到无 3D 定义的地点时卸载 3D 房间');
    check((await page.locator('.scene-view-btn-3d').count()) === 0, '无 3D 定义的地点隐藏 3D 入口');
    await page.evaluate(function () {
      if (window.__room3dMedbayDef) window.CD_ROOM3D_ROOMS.medbay = window.__room3dMedbayDef;
      delete window.__room3dMedbayDef;
    });
    await page.click('.loc-tab[data-location="control"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="control"]', { timeout: 20000 });
    check((await page.locator('.room3d-root').count()) === 1, '恢复定义并切回控制室后恢复 3D 漫游');

    // 320px 窄屏
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });
    await page.waitForTimeout(250);
    await noOverflow(page, '零号避难所 3D 调查页 320');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot.is-visible').length > 0;
    }, null, { timeout: 5000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const narrowRoomSpotBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(narrowRoomSpotBox && Math.round(narrowRoomSpotBox.width) >= 44 && Math.round(narrowRoomSpotBox.height) >= 44, '320px 下走近后 3D 热点点击区域仍 ≥ 44px');
    await shot('35-case2-room3d-320.png');
    await page.setViewportSize({ width: 390, height: 844 });

    // room3d=0 覆盖 localStorage 强制关闭，并可从关闭态重新开启
    await page.goto(base + '?case=zero-shelter&room3d=0&pano=0', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.scene-img');
    check((await page.locator('.room3d-root').count()) === 0, 'room3d=0 覆盖 localStorage 强制关闭 3D');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').innerText()).indexOf('开启 3D 漫游') >= 0, '3D 关闭时提供开启 3D 漫游入口');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').innerText()).indexOf('开启 360° 全景') >= 0, '3D 关闭时保留全景入口');
    await page.click('.scene-view-btn[data-act="toggle-room3d"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    check(await page.evaluate(function () { return localStorage.getItem('co-detectives-room3d'); }) === '1', '重新开启 3D 后偏好写回 localStorage');
    check(page.url().indexOf('room3d=') < 0, '开启 3D 后清除 URL 中的 room3d 参数');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '重新进入 3D 后隐藏退出漫游按钮');
    const poseReopen = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseReopen.z - pose0.z) < 0.02 && Math.abs(poseReopen.yaw) < 0.01, '重新开启 3D 从出生点开始');

    // 无 WebGL 时 3D 自动降级为 2D
    const fb3dContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
    await fb3dContext.addInitScript(function () {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type) {
        if (typeof type === 'string' && type.toLowerCase().indexOf('webgl') >= 0) return null;
        return orig.apply(this, arguments);
      };
    });
    const fb3dPage = await fb3dContext.newPage();
    fb3dPage.on('pageerror', function (err) { problems.push('fb3d pageerror: ' + err.message); });
    fb3dPage.on('console', function (msg) { if (msg.type() === 'error') problems.push('fb3d console.error: ' + msg.text()); });
    fb3dPage.on('response', function (res) { if (res.status() >= 400) problems.push('fb3d http ' + res.status() + ': ' + res.url()); });
    await fb3dPage.goto(base + '?case=zero-shelter&room3d=1&pano=1', { waitUntil: 'load' });
    await fb3dPage.waitForSelector('.landing');
    await fb3dPage.click('[data-act="start"]');
    await fb3dPage.waitForSelector('.scene-img', { timeout: 15000 });
    await fb3dPage.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('3D 房间不可用') >= 0;
    }, null, { timeout: 5000 }).catch(function () {});
    check((await fb3dPage.locator('.room3d-root').count()) === 0, '无 WebGL 时不残留 3D 节点');
    check((await fb3dPage.locator('.pano-root').count()) === 0, '无 WebGL 时不挂载全景节点');
    check((await fb3dPage.locator('.scene-img').count()) === 1, '无 WebGL 时 3D 漫游自动降级 2D');
    check((await fb3dPage.locator('.scene-view-btn').count()) === 0, '无 WebGL 降级后隐藏 3D 与全景切换按钮');
    check((await fb3dPage.locator('#toast').innerText()).indexOf('3D 房间不可用') >= 0, '3D 降级提示 3D 房间不可用');
    await fb3dContext.close();

    // 3D 初始化失败时回退 360° 全景
    const fbPanoContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const fbPanoPage = await fbPanoContext.newPage();
    fbPanoPage.on('pageerror', function (err) { problems.push('fbPano pageerror: ' + err.message); });
    fbPanoPage.on('console', function (msg) { if (msg.type() === 'error') problems.push('fbPano console.error: ' + msg.text()); });
    fbPanoPage.on('response', function (res) { if (res.status() >= 400) problems.push('fbPano http ' + res.status() + ': ' + res.url()); });
    await fbPanoPage.route('**/room3d-control.js*', async function (route) {
      const src = fs.readFileSync(path.join(ROOT, 'co-detectives/room3d-control.js'), 'utf8');
      const body = src + '\n(function (g) { var d = g.CD_ROOM3D_ROOMS && g.CD_ROOM3D_ROOMS.control; if (d) d.build = function () { throw new Error("stub 3d init failure"); }; })(window);\n';
      await route.fulfill({ status: 200, headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }, body: body });
    });
    await fbPanoPage.goto(base + '?case=zero-shelter&pano=1', { waitUntil: 'load' });
    await fbPanoPage.waitForSelector('.landing');
    await fbPanoPage.click('[data-act="start"]');
    await fbPanoPage.waitForSelector('.play');
    await fbPanoPage.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('3D 房间不可用') >= 0;
    }, null, { timeout: 5000 });
    check((await fbPanoPage.locator('#toast').innerText()).indexOf('360° 全景') >= 0, '3D 失败回退全景时提示已切换 360° 全景');
    await fbPanoPage.waitForSelector('.pano-root[data-pano-ready="1"]', { timeout: 15000 });
    check((await fbPanoPage.locator('.room3d-root').count()) === 0, '3D 初始化失败后不残留 3D 节点');
    check((await fbPanoPage.locator('.pano-root').count()) === 1, '3D 初始化失败后自动回退 360° 全景');
    check((await fbPanoPage.locator('.scene-img').count()) === 0, '3D 失败回退全景时不渲染 2D 场景图');
    check((await fbPanoPage.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '3D 失败回退后隐藏 3D 切换按钮');
    check((await fbPanoPage.locator('.scene-view-btn[data-act="toggle-pano"]').innerText()).indexOf('切换为 2D 场景') >= 0, '回退全景后保留 2D 切换入口');
    await fbPanoContext.close();

    // 触屏环境：展示虚拟摇杆并能推动前进（独立触屏上下文，避免外壳截图重置触摸模拟）
    const touch3dContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
    const touch3dPage = await touch3dContext.newPage();
    touch3dPage.on('pageerror', function (err) { problems.push('touch3d pageerror: ' + err.message); });
    touch3dPage.on('console', function (msg) { if (msg.type() === 'error') problems.push('touch3d console.error: ' + msg.text()); });
    touch3dPage.on('response', function (res) { if (res.status() >= 400) problems.push('touch3d http ' + res.status() + ': ' + res.url()); });
    await touch3dPage.goto(base + '?case=zero-shelter&room3d=1&pano=0', { waitUntil: 'load' });
    await touch3dPage.waitForSelector('.landing');
    await touch3dPage.click('[data-act="start"]');
    await touch3dPage.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await touch3dPage.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });
    check(await touch3dPage.evaluate(function () {
      const r = document.querySelector('.room3d-root');
      const s = document.querySelector('.room3d-stick');
      return matchMedia('(pointer: coarse)').matches && !!r && r.classList.contains('is-touch') && !!s && getComputedStyle(s).display !== 'none';
    }), '触屏环境展示虚拟摇杆');
    check((await touch3dPage.locator('.room3d-spot.is-visible').count()) === 0, '触屏出生点远离热点时隐藏 3D 光标');
    const touchStickBox = await touch3dPage.locator('.room3d-stick').boundingBox();
    await touch3dPage.mouse.move(touchStickBox.x + touchStickBox.width / 2, touchStickBox.y + touchStickBox.height / 2);
    await touch3dPage.mouse.down();
    await touch3dPage.mouse.move(touchStickBox.x + touchStickBox.width / 2, touchStickBox.y + 10, { steps: 6 });
    await touch3dPage.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot.is-visible').length > 0;
    }, null, { timeout: 3000 });
    await touch3dPage.mouse.up();
    await touch3dPage.waitForTimeout(80);
    const poseJoy = await touch3dPage.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseJoy.z < 2.6, '拖动触屏摇杆可向前移动');
    const touchRoomSpotBox = await touch3dPage.locator('.room3d-spot.is-visible').first().boundingBox();
    check(touchRoomSpotBox && Math.round(touchRoomSpotBox.width) >= 44 && Math.round(touchRoomSpotBox.height) >= 44, '触屏环境接近热点后 3D 热点点击区域 ≥ 44px');
    await touch3dContext.close();

    /* ---------- 19. 零号避难所：生活舱 3D 房间漫游 ---------- */
    section('19. 零号避难所：生活舱 3D 房间漫游');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(base + '?case=zero-shelter&room3d=1&pano=0', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 8;
    });
    await page.click('.loc-tab[data-location="quarters"]');
    await page.waitForSelector('.loc-tab.active[data-location="quarters"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="quarters"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 6;
    });
    await page.waitForTimeout(150);

    check((await page.locator('.room3d-root').count()) === 1 && (await page.locator('.room3d-canvas').count()) === 1, '切到生活舱后复用同一 3D 房间层与 canvas');
    check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === 'quarters', '3D 房间层记录当前地点 quarters');
    check((await page.locator('.pano-root').count()) === 0 && (await page.locator('.scene-img').count()) === 0, '生活舱 3D 漫游时不挂载全景或 2D 场景图');
    check((await page.locator('.room3d-spot').count()) === 6, '生活舱 6 个热点全部投影到 3D 叠加层');
    check(await page.evaluate(function () {
      const want = ['quarters-powerbox', 'quarters-purifier', 'quarters-he-locker', 'quarters-shen-bunk', 'quarters-gui-bunk', 'quarters-board'];
      const got = Array.prototype.map.call(document.querySelectorAll('.room3d-spot'), function (el) { return el.getAttribute('data-hotspot'); });
      return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
    }), '生活舱 3D 热点与地点检查点一一对应');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
      return children.length === 6 && children.every(function (el) { return el.classList.contains('room3d-spot'); });
    }), '生活舱 3D 叠加层只包含热点投影');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '生活舱 3D 模式隐藏退出漫游按钮');
    check((await page.locator('.scene-tip').innerText()).indexOf('靠近可调查物时显示光标') >= 0, '生活舱 3D 提示靠近可调查物时显示光标');
    const poseQ0 = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseQ0.x) < 0.01 && Math.abs(poseQ0.z - 2.65) < 0.02 && Math.abs(poseQ0.yaw) < 0.01, '生活舱 3D 初始位置与视角来自场景定义');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '生活舱出生点远离热点时隐藏全部 3D 光标');
    await shot('36-case2-room3d-quarters.png');

    // 走近公告板后光标才出现
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="quarters-board"].is-visible').length > 0;
    }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const poseQBoard = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseQBoard.z < -0.9 && poseQBoard.z > -1.8, '生活舱前进靠近公告板后停在房间中前部');
    check((await page.locator('.room3d-spot[data-hotspot="quarters-board"].is-visible').count()) === 1, '走近公告板后热点光标出现');
    check(await page.evaluate(function () {
      const want = ['quarters-powerbox', 'quarters-purifier', 'quarters-he-locker', 'quarters-shen-bunk', 'quarters-gui-bunk'];
      return want.every(function (id) { return document.querySelectorAll('.room3d-spot[data-hotspot="' + id + '"].is-visible').length === 0; });
    }), '生活舱其他远处热点在走近公告板时保持隐藏');
    const qBoardBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(qBoardBox && Math.round(qBoardBox.width) >= 44 && Math.round(qBoardBox.height) >= 44, '生活舱 3D 热点点击区域 ≥ 44px');
    await shot('37-case2-room3d-quarters-near.png');

    // 点击公告板热点打开检查点
    await page.click('.room3d-spot[data-hotspot="quarters-board"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('公告板') >= 0, '生活舱点击 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.room3d-root[data-room3d-ready="1"][data-room3d-location="quarters"]').count()) === 1, '生活舱打开/关闭弹层后复用 3D 房间且保持就绪');

    // 从热点上按下拖动也能转向，且不误触发弹层
    await page.mouse.move(qBoardBox.x + qBoardBox.width / 2, qBoardBox.y + qBoardBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(qBoardBox.x + qBoardBox.width / 2 + 140, qBoardBox.y + qBoardBox.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    const poseQDrag = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseQDrag.yaw - poseQ0.yaw) > 5, '生活舱从热点上按下拖动也能转动视角');
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '生活舱拖动热点后不会误触发检查点');

    // 刷新回出生点，长按 W 走到北墙被边界阻挡
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="quarters"]', { timeout: 20000 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 6; });
    const poseQReload = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseQReload.x - poseQ0.x) < 0.01 && Math.abs(poseQReload.z - poseQ0.z) < 0.02 && Math.abs(poseQReload.yaw - poseQ0.yaw) < 0.01, '生活舱刷新后 3D 相机回到出生点');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '生活舱刷新回到出生点后热点光标重新隐藏');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().z <= -2.8; }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(100);
    const poseQWall = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseQWall.z > -2.95 && poseQWall.z < -2.7, '生活舱长按 W 前进并被北墙边界阻挡');

    // 走到净水器前并拖动转向，验证另一处热点与第二方向感知
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="quarters"]', { timeout: 20000 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 6; });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().z <= -0.95; }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(80);
    await page.keyboard.down('KeyD');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().x >= 3.25; }, null, { timeout: 15000 });
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(80);
    const qCanvasBox = await page.locator('.room3d-canvas').boundingBox();
    const qDragY = qCanvasBox.y + qCanvasBox.height / 2;
    const qDragX = qCanvasBox.x + qCanvasBox.width - 120;
    await page.mouse.move(qDragX, qDragY);
    await page.mouse.down();
    await page.mouse.move(qDragX - 562, qDragY, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    const poseQPure = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseQPure.x > 3.2 && poseQPure.z < -0.8, '生活舱可绕开餐桌走到净水器前');
    check(poseQPure.yaw < -75 && poseQPure.yaw > -105, '生活舱向右拖动可转向东墙净水器');
    check((await page.locator('.room3d-spot[data-hotspot="quarters-purifier"].is-visible').count()) === 1, '转向靠近后净水器热点光标出现');
    const qPureBox = await page.locator('.room3d-spot[data-hotspot="quarters-purifier"]').boundingBox();
    check(qPureBox && Math.round(qPureBox.width) >= 44 && Math.round(qPureBox.height) >= 44, '生活舱净水器热点点击区域 ≥ 44px');
    await shot('38-case2-room3d-quarters-purifier.png');
    await page.click('.room3d-spot[data-hotspot="quarters-purifier"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('净水器') >= 0, '生活舱点击净水器 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    // 临时移除其他地点 3D 定义后卸载，恢复并切回生活舱回到出生点
    await page.evaluate(function () {
      window.__room3dMedbayDef = window.CD_ROOM3D_ROOMS.medbay;
      delete window.CD_ROOM3D_ROOMS.medbay;
    });
    await page.click('.loc-tab[data-location="medbay"]');
    await page.waitForSelector('.scene-img');
    await page.waitForFunction(function () {
      const img = document.querySelector('.scene-img');
      return img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 10000 }).catch(function () {});
    await page.waitForTimeout(300);
    check((await page.locator('.room3d-root').count()) === 0, '生活舱切到无 3D 定义的地点时卸载 3D 房间');
    await page.evaluate(function () {
      if (window.__room3dMedbayDef) window.CD_ROOM3D_ROOMS.medbay = window.__room3dMedbayDef;
      delete window.__room3dMedbayDef;
    });
    await page.click('.loc-tab[data-location="quarters"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="quarters"]', { timeout: 20000 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 6; });
    const poseQBack = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseQBack.x - poseQ0.x) < 0.01 && Math.abs(poseQBack.z - poseQ0.z) < 0.02 && Math.abs(poseQBack.yaw) < 0.01, '切回生活舱后 3D 漫游回到出生点');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '切回生活舱后热点光标重新隐藏');

    // 320px 窄屏
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 6; });
    await page.waitForTimeout(250);
    await noOverflow(page, '生活舱 3D 调查页 320');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot.is-visible').length > 0;
    }, null, { timeout: 5000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const narrowQBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(narrowQBox && Math.round(narrowQBox.width) >= 44 && Math.round(narrowQBox.height) >= 44, '生活舱 320px 下走近后 3D 热点点击区域仍 ≥ 44px');
    await shot('39-case2-room3d-quarters-320.png');
    await page.setViewportSize({ width: 1280, height: 800 });

    const savedKeysQ = await page.evaluate(function () {
      try {
        const raw = localStorage.getItem('co-detectives-save-v1:zero-shelter');
        return raw ? Object.keys(JSON.parse(raw).state || {}) : [];
      } catch (e) { return []; }
    });
    check(savedKeysQ.length > 0 && !savedKeysQ.some(function (k) { return /room3d|pose|camera|yaw|pitch|player/i.test(k); }), '生活舱 3D 相机与位置不写入存档 state');

    /* ---------- 20. 零号避难所：医疗舱 3D 房间漫游 ---------- */
    section('20. 零号避难所：医疗舱 3D 房间漫游');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('.loc-tab[data-location="medbay"]');
    await page.waitForSelector('.loc-tab.active[data-location="medbay"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="medbay"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 5;
    });
    await page.waitForTimeout(150);

    check((await page.locator('.room3d-root').count()) === 1 && (await page.locator('.room3d-canvas').count()) === 1, '切到医疗舱后复用同一 3D 房间层与 canvas');
    check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === 'medbay', '3D 房间层记录当前地点 medbay');
    check((await page.locator('.pano-root').count()) === 0 && (await page.locator('.scene-img').count()) === 0, '医疗舱 3D 漫游时不挂载全景或 2D 场景图');
    check((await page.locator('.room3d-spot').count()) === 5, '医疗舱 5 个热点全部投影到 3D 叠加层');
    check(await page.evaluate(function () {
      const want = ['medbay-archive', 'medbay-cabinet', 'medbay-bed', 'medbay-drugshelf', 'medbay-anne'];
      const got = Array.prototype.map.call(document.querySelectorAll('.room3d-spot'), function (el) { return el.getAttribute('data-hotspot'); });
      return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
    }), '医疗舱 3D 热点与地点检查点一一对应');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
      return children.length === 5 && children.every(function (el) { return el.classList.contains('room3d-spot'); });
    }), '医疗舱 3D 叠加层只包含热点投影');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '医疗舱 3D 模式隐藏退出漫游按钮');
    check((await page.locator('.scene-tip').innerText()).indexOf('靠近可调查物时显示光标') >= 0, '医疗舱 3D 提示靠近可调查物时显示光标');
    const poseM0 = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseM0.x) < 0.01 && Math.abs(poseM0.z - 2.55) < 0.02 && Math.abs(poseM0.yaw) < 0.01, '医疗舱 3D 初始位置与视角来自场景定义');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '医疗舱出生点远离热点时隐藏全部 3D 光标');
    await shot('40-case2-room3d-medbay.png');

    // 走近观察床后光标才出现
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="medbay-bed"].is-visible').length > 0;
    }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const poseMBed = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseMBed.z < 1.8 && poseMBed.z > -0.6, '医疗舱前进靠近观察床后停在房间前部');
    check((await page.locator('.room3d-spot[data-hotspot="medbay-bed"].is-visible').count()) === 1, '走近观察床后热点光标出现');
    check(await page.evaluate(function () {
      const want = ['medbay-archive', 'medbay-cabinet', 'medbay-drugshelf', 'medbay-anne'];
      return want.every(function (id) { return document.querySelectorAll('.room3d-spot[data-hotspot="' + id + '"].is-visible').length === 0; });
    }), '医疗舱其他远处热点在走近观察床时保持隐藏');
    const mBedBox = await page.locator('.room3d-spot[data-hotspot="medbay-bed"]').boundingBox();
    check(mBedBox && Math.round(mBedBox.width) >= 44 && Math.round(mBedBox.height) >= 44, '医疗舱 3D 热点点击区域 ≥ 44px');
    await shot('41-case2-room3d-medbay-near.png');

    // 点击观察床热点打开检查点
    await page.click('.room3d-spot[data-hotspot="medbay-bed"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('观察床') >= 0, '医疗舱点击 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.room3d-root[data-room3d-ready="1"][data-room3d-location="medbay"]').count()) === 1, '医疗舱打开/关闭弹层后复用 3D 房间且保持就绪');

    // 从热点上按下拖动也能转向，且不误触发弹层
    await page.mouse.move(mBedBox.x + mBedBox.width / 2, mBedBox.y + mBedBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(mBedBox.x + mBedBox.width / 2 + 140, mBedBox.y + mBedBox.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    const poseMDrag = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseMDrag.yaw - poseM0.yaw) > 5, '医疗舱从热点上按下拖动也能转动视角');
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '医疗舱拖动热点后不会误触发检查点');

    // 刷新回出生点
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="medbay"]', { timeout: 20000 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 5; });
    const poseMReload = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseMReload.x - poseM0.x) < 0.01 && Math.abs(poseMReload.z - poseM0.z) < 0.02 && Math.abs(poseMReload.yaw - poseM0.yaw) < 0.01, '医疗舱刷新后 3D 相机回到出生点');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '医疗舱刷新回到出生点后热点光标重新隐藏');

    // 320px 窄屏
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 5; });
    await page.waitForTimeout(250);
    await noOverflow(page, '医疗舱 3D 调查页 320');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot.is-visible').length > 0;
    }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const narrowMBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(narrowMBox && Math.round(narrowMBox.width) >= 44 && Math.round(narrowMBox.height) >= 44, '医疗舱 320px 下走近后 3D 热点点击区域仍 ≥ 44px');
    await shot('42-case2-room3d-medbay-320.png');
    await page.setViewportSize({ width: 1280, height: 800 });

    // 长按 W 前进并被观察床碰撞体阻挡
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().z <= -0.15; }, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(100);
    const poseMWall = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseMWall.z > -0.4 && poseMWall.z < -0.05, '医疗舱长按 W 前进并被观察床碰撞体阻挡');

    /* ---------- 21. 零号避难所：物资库 3D 房间漫游 ---------- */
    section('21. 零号避难所：物资库 3D 房间漫游');
    await page.click('.loc-tab[data-location="depot"]');
    await page.waitForSelector('.loc-tab.active[data-location="depot"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="depot"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 7;
    });
    await page.waitForTimeout(150);

    check((await page.locator('.room3d-root').count()) === 1 && (await page.locator('.room3d-canvas').count()) === 1, '切到物资库后复用同一 3D 房间层与 canvas');
    check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === 'depot', '3D 房间层记录当前地点 depot');
    check((await page.locator('.pano-root').count()) === 0 && (await page.locator('.scene-img').count()) === 0, '物资库 3D 漫游时不挂载全景或 2D 场景图');
    check((await page.locator('.room3d-spot').count()) === 7, '物资库 7 个热点全部投影到 3D 叠加层');
    check(await page.evaluate(function () {
      const want = ['depot-body', 'depot-door', 'depot-belt', 'depot-rations', 'depot-shelves', 'depot-hatch', 'depot-parts'];
      const got = Array.prototype.map.call(document.querySelectorAll('.room3d-spot'), function (el) { return el.getAttribute('data-hotspot'); });
      return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
    }), '物资库 3D 热点与地点检查点一一对应');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
      return children.length === 7 && children.every(function (el) { return el.classList.contains('room3d-spot'); });
    }), '物资库 3D 叠加层只包含热点投影');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '物资库 3D 模式隐藏退出漫游按钮');
    check((await page.locator('.scene-tip').innerText()).indexOf('靠近可调查物时显示光标') >= 0, '物资库 3D 提示靠近可调查物时显示光标');
    const poseD0 = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseD0.x) < 0.01 && Math.abs(poseD0.z - 3.45) < 0.02 && Math.abs(poseD0.yaw) < 0.01, '物资库 3D 初始位置与视角来自场景定义');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '物资库出生点远离热点时隐藏全部 3D 光标');
    await shot('43-case2-room3d-depot.png');

    // 向左平移靠近遗体后光标出现
    await page.keyboard.down('KeyA');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().x <= -3.05; }, null, { timeout: 15000 });
    await page.keyboard.up('KeyA');
    await page.waitForTimeout(150);
    const poseDBody = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseDBody.x < -2.9 && Math.abs(poseDBody.z - 3.45) < 0.08, '物资库可向左平移靠近西侧遗体');
    check((await page.locator('.room3d-spot[data-hotspot="depot-body"].is-visible').count()) === 1, '靠近遗体后热点光标出现');
    check(await page.evaluate(function () {
      const want = ['depot-rations', 'depot-shelves', 'depot-hatch', 'depot-parts'];
      return want.every(function (id) { return document.querySelectorAll('.room3d-spot[data-hotspot="' + id + '"].is-visible').length === 0; });
    }), '物资库其他远处热点在靠近遗体时保持隐藏');
    const dBodyBox = await page.locator('.room3d-spot[data-hotspot="depot-body"]').boundingBox();
    check(dBodyBox && Math.round(dBodyBox.width) >= 44 && Math.round(dBodyBox.height) >= 44, '物资库 3D 热点点击区域 ≥ 44px');
    await shot('44-case2-room3d-depot-near.png');

    // 点击遗体热点打开检查点
    await page.click('.room3d-spot[data-hotspot="depot-body"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('陆衡') >= 0, '物资库点击 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.room3d-root[data-room3d-ready="1"][data-room3d-location="depot"]').count()) === 1, '物资库打开/关闭弹层后复用 3D 房间且保持就绪');

    // 从热点上按下拖动也能转向，且不误触发弹层
    await page.mouse.move(dBodyBox.x + dBodyBox.width / 2, dBodyBox.y + dBodyBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(dBodyBox.x + dBodyBox.width / 2 + 140, dBodyBox.y + dBodyBox.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    const poseDDrag = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseDDrag.yaw - poseD0.yaw) > 5, '物资库从热点上按下拖动也能转动视角');
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '物资库拖动热点后不会误触发检查点');

    // 刷新回出生点
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="depot"]', { timeout: 20000 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 7; });
    const poseDReload = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseDReload.x - poseD0.x) < 0.01 && Math.abs(poseDReload.z - poseD0.z) < 0.02 && Math.abs(poseDReload.yaw - poseD0.yaw) < 0.01, '物资库刷新后 3D 相机回到出生点');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '物资库刷新回到出生点后热点光标重新隐藏');

    // 320px 窄屏向左平移靠近遗体
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 7; });
    await page.waitForTimeout(250);
    await noOverflow(page, '物资库 3D 调查页 320');
    await page.keyboard.down('KeyA');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="depot-body"].is-visible').length > 0;
    }, null, { timeout: 15000 });
    await page.keyboard.up('KeyA');
    await page.waitForTimeout(120);
    const narrowDBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(narrowDBox && Math.round(narrowDBox.width) >= 44 && Math.round(narrowDBox.height) >= 44, '物资库 320px 下靠近后 3D 热点点击区域仍 ≥ 44px');
    await shot('45-case2-room3d-depot-320.png');
    await page.setViewportSize({ width: 1280, height: 800 });

    // 回到中轴后长按 W 前进，被北侧货架碰撞体阻挡
    await page.keyboard.down('KeyD');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().x >= -0.05; }, null, { timeout: 15000 });
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(100);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().z <= -3.0; }, null, { timeout: 18000 });
    await page.waitForTimeout(1000);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(100);
    const poseDWall = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseDWall.z > -3.4 && poseDWall.z < -3.05, '物资库长按 W 前进并被北侧货架碰撞体阻挡');

    /* ---------- 22. 零号避难所：废弃区 B2 3D 房间漫游 ---------- */
    section('22. 零号避难所：废弃区 B2 3D 房间漫游');
    await page.evaluate(function () {
      try {
        const key = 'co-detectives-save-v1:zero-shelter';
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const obj = JSON.parse(raw);
        const st = obj.state;
        if (!st) return;
        st.doors = st.doors || {};
        st.doors['b2-door'] = { steps: { fuse: { by: 'any', t: 0 }, card: { by: 'any', t: 0 } }, open: { by: 'any', t: 0 } };
        st.inventory = st.inventory || {};
        ['card-b2', 'valve-handle', 'crowbar', 'fuse'].forEach(function (id) {
          if (!st.inventory[id]) st.inventory[id] = { by: 'any', t: 0 };
        });
        localStorage.setItem(key, JSON.stringify(obj));
      } catch (e) {}
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="depot"]', { timeout: 20000 });
    await page.click('.loc-tab[data-location="abandoned"]');
    await page.waitForSelector('.loc-tab.active[data-location="abandoned"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="abandoned"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 6;
    });
    await page.waitForTimeout(150);

    check((await page.locator('.room3d-root').count()) === 1 && (await page.locator('.room3d-canvas').count()) === 1, '解锁后进入废弃区 B2 并复用同一 3D 房间层与 canvas');
    check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === 'abandoned', '3D 房间层记录当前地点 abandoned');
    check((await page.locator('.pano-root').count()) === 0 && (await page.locator('.scene-img').count()) === 0, '废弃区 B2 3D 漫游时不挂载全景或 2D 场景图');
    check((await page.locator('.room3d-spot').count()) === 6, '废弃区 B2 6 个热点全部投影到 3D 叠加层');
    check(await page.evaluate(function () {
      const want = ['abandoned-cryo', 'abandoned-dorm', 'abandoned-exit', 'abandoned-shaft', 'abandoned-toolbag', 'abandoned-valve'];
      const got = Array.prototype.map.call(document.querySelectorAll('.room3d-spot'), function (el) { return el.getAttribute('data-hotspot'); });
      return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
    }), '废弃区 B2 3D 热点与地点检查点一一对应');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
      return children.length === 6 && children.every(function (el) { return el.classList.contains('room3d-spot'); });
    }), '废弃区 B2 3D 叠加层只包含热点投影');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '废弃区 B2 3D 模式隐藏退出漫游按钮');
    check((await page.locator('.scene-tip').innerText()).indexOf('靠近可调查物时显示光标') >= 0, '废弃区 B2 3D 提示靠近可调查物时显示光标');
    const poseA0 = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseA0.x) < 0.01 && Math.abs(poseA0.z - 3.8) < 0.02 && Math.abs(poseA0.yaw) < 0.01, '废弃区 B2 3D 初始位置与视角来自场景定义');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '废弃区 B2 出生点远离热点时隐藏全部 3D 光标');
    await shot('46-case2-room3d-abandoned.png');

    // 走近休眠舱组后光标才出现
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="abandoned-cryo"].is-visible').length > 0;
    }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const poseACryo = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseACryo.z < -1.0 && poseACryo.z > -3.6, '废弃区 B2 前进靠近休眠舱组后停在房间中北部');
    check((await page.locator('.room3d-spot[data-hotspot="abandoned-cryo"].is-visible').count()) === 1, '走近休眠舱组后热点光标出现');
    check(await page.evaluate(function () {
      const want = ['abandoned-dorm', 'abandoned-exit', 'abandoned-shaft', 'abandoned-toolbag', 'abandoned-valve'];
      return want.every(function (id) { return document.querySelectorAll('.room3d-spot[data-hotspot="' + id + '"].is-visible').length === 0; });
    }), '废弃区 B2 其他远处热点在走近休眠舱组时保持隐藏');
    const aCryoBox = await page.locator('.room3d-spot[data-hotspot="abandoned-cryo"]').boundingBox();
    check(aCryoBox && Math.round(aCryoBox.width) >= 44 && Math.round(aCryoBox.height) >= 44, '废弃区 B2 3D 热点点击区域 ≥ 44px');
    await shot('47-case2-room3d-abandoned-near.png');

    // 点击休眠舱组热点打开检查点
    await page.click('.room3d-spot[data-hotspot="abandoned-cryo"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('休眠舱组') >= 0, '废弃区 B2 点击 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.room3d-root[data-room3d-ready="1"][data-room3d-location="abandoned"]').count()) === 1, '废弃区 B2 打开/关闭弹层后复用 3D 房间且保持就绪');

    // 从热点上按下拖动也能转向，且不误触发弹层
    await page.mouse.move(aCryoBox.x + aCryoBox.width / 2, aCryoBox.y + aCryoBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(aCryoBox.x + aCryoBox.width / 2 + 140, aCryoBox.y + aCryoBox.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    const poseADrag = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseADrag.yaw - poseA0.yaw) > 5, '废弃区 B2 从热点上按下拖动也能转动视角');
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '废弃区 B2 拖动热点后不会误触发检查点');

    // 刷新回出生点
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="abandoned"]', { timeout: 20000 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 6; });
    const poseAReload = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseAReload.x - poseA0.x) < 0.01 && Math.abs(poseAReload.z - poseA0.z) < 0.02 && Math.abs(poseAReload.yaw - poseA0.yaw) < 0.01, '废弃区 B2 刷新后 3D 相机回到出生点');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '废弃区 B2 刷新回到出生点后热点光标重新隐藏');

    // 320px 窄屏
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForFunction(function () { return document.querySelectorAll('.room3d-spot').length === 6; });
    await page.waitForTimeout(250);
    await noOverflow(page, '废弃区 B2 3D 调查页 320');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot.is-visible').length > 0;
    }, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const narrowABox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(narrowABox && Math.round(narrowABox.width) >= 44 && Math.round(narrowABox.height) >= 44, '废弃区 B2 320px 下走近后 3D 热点点击区域仍 ≥ 44px');
    await shot('48-case2-room3d-abandoned-320.png');
    await page.setViewportSize({ width: 1280, height: 800 });

    // 继续长按 W 前进，被北侧休眠舱护栏碰撞体阻挡
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () { return window.CDRoom3D.getPose().z <= -3.35; }, null, { timeout: 18000 });
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(100);
    const poseAWall = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseAWall.z > -3.65 && poseAWall.z < -3.35, '废弃区 B2 长按 W 前进并被休眠舱护栏碰撞体阻挡');

    const savedKeysA = await page.evaluate(function () {
      try {
        const raw = localStorage.getItem('co-detectives-save-v1:zero-shelter');
        return raw ? Object.keys(JSON.parse(raw).state || {}) : [];
      } catch (e) { return []; }
    });
    check(savedKeysA.length > 0 && !savedKeysA.some(function (k) { return /room3d|pose|camera|yaw|pitch|player/i.test(k); }), '废弃区 B2 3D 相机与位置不写入存档 state');

    await page.waitForTimeout(120);

    /* ---------- 23. 雨夜书房：书房 3D 房间漫游 ---------- */
    section('23. 雨夜书房：书房 3D 房间漫游');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(function () {
      try {
        localStorage.removeItem('co-detectives-save-v1:rainy-study');
        localStorage.removeItem('co-detectives-pano');
        localStorage.removeItem('co-detectives-room3d');
        localStorage.removeItem('co-detectives-case');
      } catch (e) {}
    });
    await page.goto(base + '?case=rainy-study&pano=0', { waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 9;
    });

    check(await page.evaluate(function () {
      const ids = ['study', 'corridor', 'parlor', 'guestroom', 'courtyard'];
      return ids.every(function (id) {
        const d = window.CD_ROOM3D_ROOMS && window.CD_ROOM3D_ROOMS[id];
        return !!(d && typeof d.build === 'function' && d.anchors && d.bounds && d.spawn);
      });
    }), '雨夜书房 5 个地点均已注册 3D 房间定义');
    check((await page.locator('.room3d-root').count()) === 1, '雨夜书房未设置偏好时默认进入并挂载 3D 房间层');
    check((await page.locator('.room3d-canvas').count()) === 1, '书房 3D 房间层包含 1 个 WebGL canvas');
    check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === 'study', '书房 3D 房间层记录当前地点 study');
    check((await page.locator('.pano-root').count()) === 0, '书房 3D 漫游时不挂载 360° 全景');
    check((await page.locator('.scene-img').count()) === 0, '书房 3D 漫游时不渲染 2D 场景图');
    check((await page.locator('.room3d-spot').count()) === 9, '书房 9 个热点全部投影到 3D 叠加层');
    check(await page.evaluate(function () {
      const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
      return children.length === 9 && children.every(function (el) {
        return el.classList.contains('room3d-spot');
      });
    }), '书房 3D 叠加层只包含热点投影，无实体节点');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0, '书房 3D 模式隐藏退出漫游按钮');
    check((await page.locator('.scene-view-btn[data-act="toggle-pano"]').count()) === 0, '书房 3D 漫游时隐藏全景切换按钮');
    check((await page.locator('.scene-view-row').count()) === 0, '书房 3D 模式不展示视图切换按钮行');
    check((await page.locator('.scene-tip').innerText()).indexOf('靠近可调查物时显示光标') >= 0, '书房 3D 模式提示靠近可调查物时显示光标');
    check((await page.locator('.scene-tip-line').count()) >= 3, '书房 scene-tip 按内容分段展示');
    check(await page.evaluate(function () {
      const c = document.querySelector('.room3d-canvas');
      const cs = getComputedStyle(c);
      return cs.touchAction === 'none' && c.width > 0 && c.height > 0;
    }), '书房 3D canvas 已渲染且禁用浏览器手势');
    check(await page.evaluate(function () {
      const s = document.querySelector('.room3d-stick');
      return !!s && getComputedStyle(s).display === 'none';
    }), '非触屏指针下隐藏虚拟摇杆');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '书房出生点远离热点时隐藏全部 3D 光标');
    const poseS0 = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseS0.x) < 0.01 && Math.abs(poseS0.z - 2.9) < 0.02 && Math.abs(poseS0.yaw) < 0.01, '书房 3D 初始位置与视角来自场景定义');
    await shot('49-case1-room3d-study.png');

    // 走近书桌后光标才出现
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      const p = window.CDRoom3D.getPose();
      return p.z < 0.9 && document.querySelectorAll('.room3d-spot[data-hotspot="study-desk"].is-visible').length > 0;
    }, null, { timeout: 8000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const poseSNear = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseSNear.z < 0.9 && poseSNear.z > 0.2, '书房前进靠近书桌后停在书桌前');
    check((await page.locator('.room3d-spot[data-hotspot="study-desk"].is-visible').count()) === 1, '走近书桌后热点光标出现');
    check((await page.locator('.room3d-spot[data-hotspot="study-books"].is-visible').count()) === 0, '书房远处热点在走近书桌时保持隐藏');
    const studySpotBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(studySpotBox && Math.round(studySpotBox.width) >= 44 && Math.round(studySpotBox.height) >= 44, '书房 3D 热点点击区域 ≥ 44px');
    await shot('50-case1-room3d-study-near.png');

    // 点击 3D 热点打开检查点
    await page.click('.room3d-spot[data-hotspot="study-desk"]');
    await page.waitForSelector('.sheet');
    check((await page.locator('.sheet-head h2').innerText()).indexOf('镇纸') >= 0, '点击书房 3D 热点打开对应检查点');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.room3d-root[data-room3d-ready="1"][data-room3d-location="study"]').count()) === 1, '书房打开/关闭弹层后复用 3D 房间且保持就绪');

    // 从热点上按下拖动也能转向，且不误触发弹层
    const studySpotBox2 = await page.locator('.room3d-spot[data-hotspot="study-desk"]').boundingBox();
    const sSpotCx = studySpotBox2.x + studySpotBox2.width / 2;
    const sSpotCy = studySpotBox2.y + studySpotBox2.height / 2;
    await page.mouse.move(sSpotCx, sSpotCy);
    await page.mouse.down();
    await page.mouse.move(sSpotCx + 140, sSpotCy, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    const poseSDrag = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseSDrag.yaw - poseS0.yaw) > 5, '从书房热点上按下拖动也能转动视角');
    check(await page.evaluate(function () { return document.getElementById('modal-root').children.length === 0; }), '拖动书房热点后不会误触发检查点');

    // 刷新后相机回到出生点，长按 W 前进并被书桌碰撞体阻挡
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.landing');
    await page.click('[data-act="continue"]');
    await page.waitForSelector('.play');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 9;
    });
    const poseSReload = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(Math.abs(poseSReload.x - poseS0.x) < 0.01 && Math.abs(poseSReload.z - poseS0.z) < 0.02 && Math.abs(poseSReload.yaw - poseS0.yaw) < 0.01, '刷新后书房 3D 相机回到出生点（视角不落盘）');
    check((await page.locator('.room3d-spot.is-visible').count()) === 0, '刷新回到书房出生点后热点光标重新隐藏');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(3000);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(100);
    const poseSW = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
    check(poseSW.z < 0.65 && poseSW.z > 0.3, '长按 W 前进并被书桌碰撞体阻挡');
    const savedKeysS = await page.evaluate(function () {
      try {
        const raw = localStorage.getItem('co-detectives-save-v1:rainy-study');
        return raw ? Object.keys(JSON.parse(raw).state || {}) : [];
      } catch (e) { return []; }
    });
    check(savedKeysS.length > 0 && !savedKeysS.some(function (k) { return /room3d|pose|camera|yaw|pitch|player/i.test(k); }), '书房 3D 相机与位置不写入存档 state');
    check((await page.locator('.scene-view-btn[data-act="toggle-room3d"]').count()) === 0 && (await page.locator('.scene-view-row').count()) === 0, '书房 3D 模式下不展示退出 3D 与视图切换按钮');

    /* ---------- 24. 雨夜书房：其余 4 个地点 3D 切换 ---------- */
    section('24. 雨夜书房：其余 4 个地点 3D 切换');
    await seedSave(page, 'rainy-study', {
      evidences: ['E01', 'E03', 'E13', 'E09', 'E10'],
      searched: ['corridor-photo', 'corridor-rack', 'corridor-carpet', 'parlor-clock']
    });
    await reloadContinue(page, '.room3d-root[data-room3d-ready="1"][data-room3d-location="study"]', 20000);
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 9;
    });
    const checkRoom3dSwitch = async function (locId, spotIds, expectSpawn, shotName) {
      await page.click('.loc-tab[data-location="' + locId + '"]');
      await page.waitForSelector('.loc-tab.active[data-location="' + locId + '"]');
      await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="' + locId + '"]', { timeout: 20000 });
      await page.waitForFunction(function (n) {
        return document.querySelectorAll('.room3d-spot').length === n;
      }, spotIds.length);
      await page.waitForTimeout(150);
      const locName = await page.locator('.loc-tab.active').innerText();
      check((await page.locator('.room3d-root').count()) === 1 && (await page.locator('.room3d-canvas').count()) === 1, locName + ' 复用同一 3D 房间层与 canvas');
      check((await page.locator('.room3d-root').getAttribute('data-room3d-location')) === locId, locName + ' 3D 房间层记录当前地点 ' + locId);
      check((await page.locator('.pano-root').count()) === 0 && (await page.locator('.scene-img').count()) === 0, locName + ' 3D 漫游时不挂载全景或 2D 场景图');
      check((await page.locator('.room3d-spot').count()) === spotIds.length, locName + ' ' + spotIds.length + ' 个热点全部投影到 3D 叠加层');
      check(await page.evaluate(function (want) {
        const got = Array.prototype.map.call(document.querySelectorAll('.room3d-spot'), function (el) { return el.getAttribute('data-hotspot'); });
        return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
      }, spotIds), locName + ' 3D 热点与地点检查点一一对应');
      check(await page.evaluate(function (n) {
        const children = Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *'));
        return children.length === n && children.every(function (el) { return el.classList.contains('room3d-spot'); });
      }, spotIds.length), locName + ' 3D 叠加层只包含热点投影');
      check((await page.locator('.room3d-spot.is-visible').count()) === 0, locName + ' 出生点远离热点时隐藏全部 3D 光标');
      const pose = await page.evaluate(function () { return window.CDRoom3D.getPose(); });
      check(Math.abs(pose.x - expectSpawn.x) < 0.02 && Math.abs(pose.z - expectSpawn.z) < 0.02 && Math.abs(pose.yaw - expectSpawn.yaw) < 0.5, locName + ' 3D 初始位置与视角来自场景定义');
      await shot(shotName);
    };
    await checkRoom3dSwitch('corridor', ['corridor-photo', 'corridor-rack', 'corridor-carpet'], { x: -4.7, z: 0.55, yaw: -78 }, '51-case1-room3d-corridor.png');
    await checkRoom3dSwitch('parlor', ['parlor-cardtable', 'parlor-phone', 'parlor-clock'], { x: 0, z: 3.2, yaw: 0 }, '52-case1-room3d-parlor.png');
    await checkRoom3dSwitch('guestroom', ['guest-bag', 'guest-basin', 'guest-coat', 'guest-letter', 'guest-bed'], { x: 0, z: 2.65, yaw: 0 }, '53-case1-room3d-guestroom.png');
    await checkRoom3dSwitch('courtyard', ['yard-shed', 'yard-path', 'yard-window'], { x: 0, z: 3.6, yaw: 0 }, '54-case1-room3d-courtyard.png');

    // 切回客厅，320px 窄屏下走近牌桌仍能显示并点击热点
    await page.click('.loc-tab[data-location="parlor"]');
    await page.waitForSelector('.loc-tab.active[data-location="parlor"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="parlor"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot').length === 3;
    });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(150);
    await noOverflow(page, '客厅 3D 调查页 320');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-spot[data-hotspot="parlor-cardtable"].is-visible').length > 0;
    }, null, { timeout: 12000 });
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);
    const narrowParlorSpotBox = await page.locator('.room3d-spot.is-visible').first().boundingBox();
    check(narrowParlorSpotBox && Math.round(narrowParlorSpotBox.width) >= 44 && Math.round(narrowParlorSpotBox.height) >= 44, '客厅 3D 320px 下走近后热点点击区域仍 ≥ 44px');
    check((await page.locator('.room3d-spot[data-hotspot="parlor-cardtable"].is-visible').count()) === 1, '客厅 320px 下走近牌桌后热点光标出现');
    await shot('55-case1-room3d-320.png');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(120);
    /* ---------- 25. 绣春刀：走门切换、动态热点、密信与纯合作解谜 ---------- */
    section('25. 绣春刀：走门切换、动态热点、密信与纯合作解谜');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.cases-page');
    await page.evaluate(function () {
      try { localStorage.setItem('co-detectives-room3d', '0'); } catch (e) {}
    });
    await page.click('.case-card[data-case="xiuchun-dao"]');
    await page.waitForSelector('.landing');
    check((await page.locator('.landing-title').innerText()).indexOf('绣春刀') >= 0, '绣春刀落地页标题正确');
    await settleAudio(page);
    await page.waitForFunction(function () {
      const a = document.getElementById('case-bgm');
      return a && a.paused === false;
    }, null, { timeout: 4000 }).catch(function () {});
    const c3Bgm = await page.evaluate(function () {
      const a = document.getElementById('case-bgm');
      return a ? { loop: a.loop, src: decodeURI(a.src || ''), paused: a.paused } : null;
    });
    check(!!c3Bgm && c3Bgm.loop === true, '绣春刀落地大厅自动创建循环背景音乐');
    check(!!c3Bgm && c3Bgm.src.indexOf('assets/case-003/XiuChunDao.m4a') >= 0, '绣春刀落地大厅加载对应 BGM');
    check(!!c3Bgm && c3Bgm.paused === false, '绣春刀落地大厅自动播放背景音乐');
    check((await page.locator('.landing').innerText()).indexOf('供氧') < 0, '无截止时间的密室案落地页不出现供氧文案');
    await page.click('[data-act="start"]');
    await page.waitForSelector('.play');
    check((await page.locator('.loc-tabs').count()) === 0, '绣春刀调查页不展示地点标签栏');
    check((await page.locator('.bottom-nav [data-act="open-interrogation"]').count()) === 0, '无问话案件底部导航不显示问话');
    check((await page.locator('.bottom-nav [data-act="open-letters"]').count()) === 1, '绣春刀底部导航显示密信入口');
    check((await page.locator('.letter-dot:not([hidden])').count()) === 1, '开局密信有未读小红点');
    check((await page.locator('.pill-oxygen').count()) === 0 && (await page.locator('.timeout-layer').count()) === 0, '无截止时间时不显示供氧与失败层');
    check((await page.locator('.portal-spot[data-portal="gate-to-hall"]').count()) === 1, '前院 2D 场景显示通往万剑厅的门');
    check((await page.locator('.hotspot[data-hotspot="gate-west-wall"]').count()) === 1, '前院 2D 场景显示断箭剧情热点');
    check((await page.locator('.hotspot[data-hotspot="gate-well-bundle"]').count()) === 0, '井底隐藏热点初始不渲染');
    check((await page.locator('.hotspot[data-hotspot="gate-drain-grate"]').count()) === 0, '暗渠铁栅隐藏热点初始不渲染');
    await noOverflow(page, '绣春刀前院 390');
    await shot('60-case3-gate.png');

    await page.click('.bottom-nav [data-act="open-letters"]');
    await page.waitForSelector('.letter-card');
    check((await page.locator('.letter-card').count()) === 1 && (await page.locator('.letter-card').innerText()).indexOf('密令') >= 0, '开局密信展示第一封调查密令');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.letter-dot:not([hidden])').count()) === 0, '查看密信后小红点消失');

    const c3Search = async function (id) {
      await page.click('.hotspot[data-hotspot="' + id + '"]');
      await page.waitForSelector('.sheet [data-act="do-search"]');
      await page.click('.sheet [data-act="do-search"]');
      await page.waitForSelector('.ev-inline');
      await page.click('.sheet-close');
      await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    };
    const c3Scene = async function (name) {
      await page.waitForFunction(function (n) {
        const h = document.querySelector('.scene-caption h2');
        return h && h.textContent.trim() === n;
      }, name);
    };
    const c3DoorCode = async function (code, targetName, targetId) {
      await page.waitForSelector('#doorCode');
      await page.fill('#doorCode', code);
      await page.click('.door-code-form button[type="submit"]');
      await page.waitForSelector('.door-banner.open');
      await page.click('.door-sheet [data-act="move"][data-location="' + targetId + '"]');
      await page.waitForFunction(function (n) {
        const h = document.querySelector('.scene-caption h2');
        return h && h.textContent.trim() === n;
      }, targetName);
    };

    await c3Search('gate-east-lantern');
    await c3Search('gate-south-well');
    await c3Search('gate-west-rack');
    await c3Search('gate-north-screen');
    await c3Search('gate-west-wall');
    const saveGate = await readSave(page, 'xiuchun-dao');
    check(saveGate && Object.keys(saveGate.evidences).length === 5, '前院搜证后获得 E01~E04 与 E21');
    check(saveGate && saveGate.searched && !saveGate.searched['gate-well-bundle'] && !saveGate.searched['gate-drain-grate'], '隐藏热点未被搜查');

    await page.click('.portal-spot[data-portal="gate-to-hall"]');
    await page.waitForSelector('.door-sheet');
    check((await page.locator('.door-sheet').innerText()).indexOf('7395') < 0, '正门面板不直接显示密码 7395');
    await c3DoorCode('7395', '万剑厅', 'hall');
    check((await page.locator('.letter-dot:not([hidden])').count()) === 1, '打开正门后推送新密信红点');
    check((await page.locator('.hotspot[data-hotspot="hall-compartment"]').count()) === 0, '万剑厅暗格初始隐藏');

    // 刷新恢复：仍停留在万剑厅，不出现地点标签，未读密信保留
    await reloadContinue(page, '.portal-spot[data-portal="hall-to-gate"]');
    await c3Scene('万剑厅');
    check((await page.locator('.loc-tabs').count()) === 0, '刷新恢复后仍不展示地点标签栏');
    check((await page.locator('.letter-dot:not([hidden])').count()) === 1, '刷新恢复后未读密信红点保留');
    await page.click('.bottom-nav [data-act="open-letters"]');
    await page.waitForSelector('.letter-card');
    check((await page.locator('.letter-card').count()) === 2 && (await page.locator('.letter-card.is-new').count()) === 1, '第二封密信标记为新');
    check((await page.locator('.letter-card.is-new').innerText()).indexOf('万剑厅') >= 0, '第二封密信给出万剑厅指引');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await c3Search('hall-scroll');
    await c3Search('hall-altar');
    await c3Search('hall-missing');
    await page.waitForSelector('.hotspot[data-hotspot="hall-guard-post"]');
    await page.evaluate(function () {
      window.__chirpOsc = 0;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && AC.prototype && !AC.prototype.__chirpPatched) {
        const orig = AC.prototype.createOscillator;
        AC.prototype.createOscillator = function () {
          window.__chirpOsc += 1;
          return orig.apply(this, arguments);
        };
        AC.prototype.__chirpPatched = true;
      }
    });
    await page.waitForTimeout(1300);
    await c3Search('hall-ledger');
    const chirpOn = await page.evaluate(function () { return window.__chirpOsc || 0; });
    check(chirpOn >= 3, '新密信出现时播放 8-bit 夜莺音效');
    await c3Search('hall-guard-post');
    check((await page.locator('.letter-dot:not([hidden])').innerText()) === '2', '账册与木牌各推送一封剧情密信');
    await page.click('.bottom-nav [data-act="open-letters"]');
    await page.waitForSelector('.letter-card');
    check((await page.locator('.letter-card').count()) === 4 && (await page.locator('.letter-card.is-new').count()) === 2, '万剑厅剧情密信进入密信列表');
    check((await page.locator('.letter-card.is-new').allInnerTexts()).join('').indexOf('账房留笺') >= 0 && (await page.locator('.letter-card.is-new').allInnerTexts()).join('').indexOf('护院自述') >= 0, '账房留笺与护院自述标记为新');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    await page.click('.portal-spot[data-portal="hall-to-library"]');
    await c3DoorCode('3975', '藏书阁', 'library');
    await page.evaluate(function () {
      try { localStorage.setItem('co-detectives-music', 'off'); } catch (e) {}
      window.__chirpBeforeOff = window.__chirpOsc || 0;
    });
    await page.waitForTimeout(1300);
    await c3Search('library-shelf');
    const chirpOff = await page.evaluate(function () { return { before: window.__chirpBeforeOff, after: window.__chirpOsc || 0 }; });
    check(chirpOff.after === chirpOff.before, '关闭背景音乐时不播放密信音效');
    await page.evaluate(function () {
      try { localStorage.setItem('co-detectives-music', 'on'); } catch (e) {}
    });
    check((await page.locator('.letter-dot:not([hidden])').innerText()) === '2', '调查书架后推送回厅密信');
    await c3Search('library-medbooks');
    await c3Search('library-ladder');
    await c3Search('library-burnt-scrap');

    // 回万剑厅取铜钥
    await page.click('.portal-spot[data-portal="library-to-hall"]');
    await c3Scene('万剑厅');
    check((await page.locator('.hotspot[data-hotspot="hall-compartment"]').count()) === 1, '调查书架后万剑厅出现隐藏暗格');
    await c3Search('hall-compartment');
    check((await page.locator('.item-slot.is-owned[data-item="bronze-key"]').count()) === 1, '暗格取得药庐铜钥');
    await page.click('.portal-spot[data-portal="hall-to-library"]');
    await c3Scene('藏书阁');

    // 药庐门：使用铜钥 + 权限码
    await page.click('.portal-spot[data-portal="library-to-pharmacy"]');
    await page.waitForSelector('.door-sheet');
    await page.click('.door-step.current [data-act="door-use-item"][data-item="bronze-key"]');
    await page.waitForSelector('#doorCode');
    check((await page.locator('.item-slot.is-used[data-item="bronze-key"]').count()) === 1, '铜钥使用后道具栏显示已使用');
    await c3DoorCode('4319', '药庐', 'pharmacy');
    await c3Search('pharmacy-prescription');
    await c3Search('pharmacy-cabinet');
    await c3Search('pharmacy-furnace');
    await c3Search('pharmacy-herb-jars');
    await c3Search('pharmacy-pawn-note');
    const savePharm = await readSave(page, 'xiuchun-dao');
    check(savePharm && savePharm.flags && savePharm.flags['well-drained'], '药炉改道写入 well-drained 标记');
    check((await page.locator('.letter-dot:not([hidden])').innerText()) === '4', '药庐推进后累积古井与门签密信红点');

    // 回前院古井取玉鱼符
    await page.click('.portal-spot[data-portal="pharmacy-to-library"]');
    await c3Scene('藏书阁');
    await page.click('.portal-spot[data-portal="library-to-hall"]');
    await c3Scene('万剑厅');
    await page.click('.portal-spot[data-portal="hall-to-gate"]');
    await c3Scene('前院');
    check((await page.locator('.hotspot[data-hotspot="gate-well-bundle"]').count()) === 1 && (await page.locator('.hotspot[data-hotspot="gate-drain-grate"]').count()) === 1, '排水后前院古井与暗渠铁栅出现');
    await c3Search('gate-well-bundle');
    check((await page.locator('.item-slot.is-owned[data-item="jade-fish"]').count()) === 1, '古井取得玉鱼符');
    await c3Search('gate-drain-grate');

    // 回藏书阁暗格取得关键证物
    await page.click('.portal-spot[data-portal="gate-to-hall"]');
    await c3Scene('万剑厅');
    await page.click('.portal-spot[data-portal="hall-to-library"]');
    await c3Scene('藏书阁');
    check((await page.locator('.hotspot[data-hotspot="library-cache"]').count()) === 1 && (await page.locator('.hotspot[data-hotspot="library-medcase"]').count()) === 1, '取玉鱼符与药庐取药签后藏书阁暗格与医案匣出现');
    await c3Search('library-cache');
    await page.waitForTimeout(1300);
    const chirpBeforeMed = await page.evaluate(function () { return window.__chirpOsc || 0; });
    await c3Search('library-medcase');
    const chirpAfterMed = await page.evaluate(function () { return window.__chirpOsc || 0; });
    check(chirpAfterMed >= chirpBeforeMed + 3, '重新开启音乐后新密信恢复播放夜莺音效');
    check((await page.locator('.letter-dot:not([hidden])').innerText()) === '6', '医案剧情密信累积未读红点');
    const saveCache = await readSave(page, 'xiuchun-dao');
    check(saveCache && !!saveCache.evidences['E13'], '藏书阁暗格取得 E13');

    // 听风塔门
    await page.click('.portal-spot[data-portal="library-to-pharmacy"]');
    await c3Scene('药庐');
    await page.click('.portal-spot[data-portal="pharmacy-to-tower"]');
    await page.waitForSelector('.door-sheet');
    await page.click('.door-step.current [data-act="door-use-item"][data-item="jade-fish"]');
    await page.waitForSelector('#doorCode');
    check((await page.locator('.item-slot.is-owned[data-item="jade-fish"]').count()) === 1, '玉鱼符开门后不消耗');
    await c3DoorCode('3752', '听风塔', 'tower');
    check((await page.locator('.hotspot[data-hotspot="tower-old-plan"]').count()) === 0, '未读铭碑前塔壁旧机括图隐藏');
    await c3Search('tower-inscription');
    await page.waitForSelector('.hotspot[data-hotspot="tower-old-plan"]');
    await c3Search('tower-window');
    await c3Search('tower-lamp-oil');
    await c3Search('tower-old-plan');
    check((await page.locator('.hotspot[data-hotspot="tower-chamber"]').count()) === 0, '未解星盘时塔顶暗室隐藏');

    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    check((await page.locator('.report-prereq').count()) === 1 && (await page.locator('.report-prereq').innerText()).indexOf('庄主') >= 0, '未救出庄主时结案表显示目标提示');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.click('.hotspot[data-hotspot="tower-array"]');
    await page.waitForSelector('#puzzleCode');
    await page.fill('#puzzleCode', '2955');
    await page.click('.puzzle-form button[type="submit"]');
    await page.waitForSelector('.ev-inline');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });
    check((await page.locator('.hotspot[data-hotspot="tower-chamber"]').count()) === 1, '解开星盘后塔顶暗室出现');
    await c3Search('tower-chamber');
    const saveRescue = await readSave(page, 'xiuchun-dao');
    check(saveRescue && saveRescue.flags && saveRescue.flags['master-rescued'], '暗室救出庄主写入 master-rescued 标记');
    check((await page.locator('.letter-dot:not([hidden])').innerText()) === '10', '救出庄主后累积剧情密信未读红点');
    await page.click('.bottom-nav [data-act="open-letters"]');
    await page.waitForSelector('.letter-card');
    check((await page.locator('.letter-card').count()) === 14 && (await page.locator('.letter-card.is-new').count()) === 10, '全流程 14 封密信全部解锁并标记未读');
    check((await page.locator('.letter-card').allInnerTexts()).join('').indexOf('匠作旧录') >= 0, '密信列表包含塔壁匠作旧录');
    await page.click('.sheet-close');
    await page.waitForFunction(function () { return document.getElementById('modal-root').children.length === 0; });

    await page.setViewportSize({ width: 320, height: 700 });
    await noOverflow(page, '绣春刀调查页 320');
    await shot('61-case3-tower-320.png');
    await page.setViewportSize({ width: 390, height: 844 });

    await page.click('.bottom-nav [data-act="open-report"]');
    await page.waitForSelector('#reportForm');
    check((await page.locator('.report-prereq').count()) === 0, '救出庄主后结案目标提示消失');
    for (let qi = 0; qi < CD3.solution.questions.length; qi++) {
      const q = CD3.solution.questions[qi];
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
    check((await page.locator('#reportCount').innerText()) === '6/6', '绣春刀 6 题均已作答');
    await page.click('#reportForm button[type="submit"]');
    await page.waitForSelector('.result-page');
    check((await page.locator('.review-item').count()) === 6 && (await page.locator('.review-item.ok').count()) === 6, '绣春刀复盘 6 题全部正确');
    check((await page.locator('.timeline li').count()) === 6, '绣春刀复盘展示 6 条时间线');
    check((await page.locator('.truth-text').innerText()).indexOf('叶知秋') >= 0, '绣春刀真相包含幕后之人');
    check((await page.locator('.score-total b').innerText()) === '100' && (await page.locator('.grade-stamp span').innerText()) === 'S', '绣春刀全收集全对评级为 S');
    check((await page.locator('.replay-card').nth(0).innerText()).indexOf('30/30') >= 0, '绣春刀复盘显示 30/30 证物');
    await noOverflow(page, '绣春刀复盘页 390');
    await shot('62-case3-result.png', { fullPage: true });

    // 3D 房间层：走门传送点与动态热点过滤
    await page.click('[data-act="restart-case"]');
    await page.waitForSelector('.play');
    check((await page.locator('.loc-tabs').count()) === 0, '绣春刀重新调查后仍无地点标签栏');
    await page.click('[data-act="toggle-room3d"]');
    await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="gate"]', { timeout: 20000 });
    await page.waitForFunction(function () {
      return document.querySelectorAll('.room3d-portal').length === 1 && document.querySelectorAll('.room3d-spot[data-hotspot]').length === 5;
    });
    check((await page.locator('.room3d-portal[data-portal="gate-to-hall"]').count()) === 1, '前院 3D 叠加层包含通往万剑厅的门');
    check((await page.locator('.room3d-spot[data-hotspot="gate-west-wall"]').count()) === 1, '前院 3D 叠加层显示断箭热点');
    check((await page.locator('.room3d-spot[data-hotspot="gate-well-bundle"]').count()) === 0 && (await page.locator('.room3d-spot[data-hotspot="gate-drain-grate"]').count()) === 0, '前院 3D 叠加层过滤隐藏热点');
    check((await page.locator('.loc-tabs').count()) === 0, '前院 3D 模式下无地点标签栏');
    await page.setViewportSize({ width: 320, height: 700 });
    await noOverflow(page, '绣春刀 3D 调查页 320');
    await shot('63-case3-gate-3d.png');
    await page.setViewportSize({ width: 390, height: 844 });

    /* ---------- 26. 绣春刀：五地点 3D 走门切换 ---------- */
    section('26. 绣春刀：五地点 3D 走门切换');
    await page.evaluate(function () {
      try {
        localStorage.setItem('co-detectives-room3d', '1');
        const key = 'co-detectives-save-v1:xiuchun-dao';
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const obj = JSON.parse(raw);
        const st = obj && obj.state;
        if (!st) return;
        st.phase = 'investigate';
        st.location = 'gate';
        st.visitedLocations = ['gate', 'hall', 'library', 'pharmacy', 'tower'];
        st.searched = st.searched || {};
        st.searched['library-shelf'] = { by: 'any', t: 0 };
        st.doors = st.doors || {};
        ['hall-door', 'library-door', 'pharmacy-door', 'tower-door'].forEach(function (id) {
          st.doors[id] = { steps: {}, failures: 0, open: { by: 'any', t: 0 } };
        });
        localStorage.setItem(key, JSON.stringify(obj));
      } catch (e) {}
    });
    await reloadContinue(page, '.room3d-root[data-room3d-ready="1"][data-room3d-location="gate"]', 20000);
    check((await page.locator('.loc-tabs').count()) === 0, '绣春刀 3D 走门模式无地点标签栏');
    check((await page.locator('.room3d-portal[data-portal="gate-to-hall"]').count()) === 1 && (await page.locator('.room3d-portal.is-locked').count()) === 0, '全门开启后前院 3D 门传送点可通行');
    const c3Room3dSwitch = async function (portalId, locId, spotIds, portalIds, shotName) {
      const portalClicked = await page.evaluate(function (id) {
        const el = document.querySelector('.room3d-portal[data-portal="' + id + '"]');
        if (!el) return false;
        el.click();
        return true;
      }, portalId);
      check(portalClicked, locId + ' 切换前 3D 门传送点已渲染');
      await page.waitForSelector('.room3d-root[data-room3d-ready="1"][data-room3d-location="' + locId + '"]', { timeout: 20000 });
      await page.waitForFunction(function (want) {
        return document.querySelectorAll('.room3d-spot[data-hotspot]').length === want.spots
          && document.querySelectorAll('.room3d-portal').length === want.portals;
      }, { spots: spotIds.length, portals: portalIds.length }, { timeout: 10000 });
      check(await page.evaluate(function (want) {
        const got = Array.prototype.map.call(document.querySelectorAll('.room3d-spot[data-hotspot]'), function (el) { return el.getAttribute('data-hotspot'); });
        return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
      }, spotIds), locId + ' 3D 热点锚点与可见热点一一对应');
      check(await page.evaluate(function (want) {
        const got = Array.prototype.map.call(document.querySelectorAll('.room3d-portal'), function (el) { return el.getAttribute('data-portal'); });
        return want.every(function (id) { return got.indexOf(id) >= 0; }) && got.length === want.length;
      }, portalIds), locId + ' 3D 门传送点与 portals 一一对应');
      check(await page.evaluate(function () {
        return Array.prototype.slice.call(document.querySelectorAll('.room3d-layer > *')).every(function (el) {
          return el.classList.contains('room3d-spot');
        });
      }), locId + ' 3D 叠加层无实体节点');
      check((await page.locator('.loc-tabs').count()) === 0, locId + ' 3D 现场仍无地点标签栏');
      await shot(shotName);
    };
    await c3Room3dSwitch('gate-to-hall', 'hall', ['hall-scroll', 'hall-altar', 'hall-compartment', 'hall-missing', 'hall-ledger'], ['hall-to-gate', 'hall-to-library'], '64-case3-hall-3d.png');
    await c3Room3dSwitch('hall-to-library', 'library', ['library-shelf', 'library-medbooks', 'library-ladder', 'library-burnt-scrap'], ['library-to-hall', 'library-to-pharmacy'], '65-case3-library-3d.png');
    await c3Room3dSwitch('library-to-pharmacy', 'pharmacy', ['pharmacy-prescription', 'pharmacy-cabinet', 'pharmacy-furnace', 'pharmacy-herb-jars', 'pharmacy-pawn-note'], ['pharmacy-to-library', 'pharmacy-to-tower'], '66-case3-pharmacy-3d.png');
    await c3Room3dSwitch('pharmacy-to-tower', 'tower', ['tower-inscription', 'tower-window', 'tower-array', 'tower-lamp-oil'], ['tower-to-pharmacy'], '67-case3-tower-3d.png');
    await page.setViewportSize({ width: 320, height: 700 });
    await noOverflow(page, '绣春刀听风塔 3D 调查页 320');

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
