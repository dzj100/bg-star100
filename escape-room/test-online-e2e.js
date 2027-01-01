#!/usr/bin/env node
'use strict';

/**
 * test-online-e2e.js — 密室逃脱·纸新娘 双人联机端到端测试
 * 自带静态服务器 + Playwright 移动视口 + 真实 Supabase（房间前缀 ms-）。
 * 覆盖：落地页联机面板 → 创建/加入房间 → 等待室 → 房主开局 →
 *       各自操作合并（拾取/解谜/用道具） → 全员到门口同意进房 →
 *       成员刷新恢复 → R2/R3 解谜 → 单人夹道占位与释放 → 房主离开关闭房间。
 * 用法：node escape-room/test-online-e2e.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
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
        if (abs.indexOf(ROOT) !== 0) { res.writeHead(403); res.end('forbidden'); return; }
        if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) abs = path.join(abs, 'index.html');
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) { res.writeHead(404); res.end('not found'); return; }
        const ext = path.extname(abs).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(abs).pipe(res);
      } catch (e) { res.writeHead(500); res.end('error'); }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

let checks = 0;
const failures = [];
const problems = [];
function check(cond, msg) {
  checks++;
  if (!cond) { failures.push(msg); console.log('  ✗ ' + msg); }
}
function section(name) { console.log('\n' + name); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function shot(page, name) {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: false });
}

async function stateOf(page) {
  return await page.evaluate(function () {
    var s = window.ESApp && window.ESApp.getState && window.ESApp.getState();
    return s ? JSON.parse(JSON.stringify(s)) : null;
  });
}

async function waitState(page, pred, label, timeout) {
  const t0 = Date.now();
  const limit = timeout || 25000;
  let last = null;
  while (Date.now() - t0 < limit) {
    try {
      last = await stateOf(page);
      if (last && pred(last)) return last;
    } catch (e) { last = { err: e.message }; }
    await sleep(180);
  }
  throw new Error('waitState timeout: ' + label + ' last=' + JSON.stringify(last).slice(0, 400));
}

async function newClient(browser, tag) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', function (e) { problems.push(tag + ' pageerror: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') problems.push(tag + ' console.error: ' + m.text().slice(0, 300)); });
  page.on('response', function (r) { if (r.status() >= 400) problems.push(tag + ' HTTP ' + r.status() + ' ' + r.url()); });
  page.on('requestfailed', function (r) {
    const errText = (r.failure() && r.failure().errorText) || '';
    if (errText.indexOf('ERR_ABORTED') >= 0) return;
    problems.push(tag + ' requestfailed: ' + r.url() + ' ' + errText);
  });
  return { ctx: ctx, page: page, tag: tag };
}

async function gotoNear(page, id) {
  const stand = await page.evaluate(function (objId) {
    var eng = window.ESEngine;
    var a = eng.getAnchorOf(objId);
    if (!a) return null;
    var state = window.ESApp.getState();
    var actor = (window.ESApp && window.ESApp.actor) || 'local';
    var scene = window.ESState.viewerScene(state, actor);
    var obj = window.ESState.findObject(ES_CHAPTERS['paper-bride'], scene, objId);
    var rad = obj && obj.radius ? obj.radius : 2.2;
    var def = window.ES_SCENES[scene];
    var cols = eng.getColliders();
    function collides(x, z) {
      var r = 0.3;
      if (x < def.bounds.minX + r || x > def.bounds.maxX - r || z < def.bounds.minZ + r || z > def.bounds.maxZ - r) return true;
      for (var i = 0; i < cols.length; i++) {
        var c = cols[i];
        if (c.r != null && c.w == null) {
          var dx = x - c.x, dz = z - c.z, rr = r + c.r;
          if (dx * dx + dz * dz < rr * rr) return true;
        } else {
          var hw = (c.w || 0) / 2, hd = (c.d || 0) / 2;
          if (x > c.x - hw - r && x < c.x + hw + r && z > c.z - hd - r && z < c.z + hd + r) return true;
        }
      }
      return false;
    }
    var room = ES_CHAPTERS['paper-bride'].rooms[scene];
    var others = [];
    (room.objects || []).forEach(function (o) {
      if (o.id === objId) return;
      var oa = eng.getAnchorOf(o.id);
      if (oa) others.push({ x: oa.x, z: oa.z, r: o.radius || 2.2 });
    });
    var p = eng.getPlayerPos();
    var best = null, bestD = 1e9;
    for (var i = 0; i < 32; i++) {
      var ang = (i / 32) * Math.PI * 2;
      var ks = [0.5, 0.62, 0.75, 0.88];
      for (var ki = 0; ki < ks.length; ki++) {
        var cx = a.x + Math.cos(ang) * rad * ks[ki], cz = a.z + Math.sin(ang) * rad * ks[ki];
        if (collides(cx, cz)) continue;
        var dTarget = Math.sqrt((cx - a.x) * (cx - a.x) + (cz - a.z) * (cz - a.z));
        var shadowed = false;
        for (var oi = 0; oi < others.length; oi++) {
          var o = others[oi];
          var dO = Math.sqrt((cx - o.x) * (cx - o.x) + (cz - o.z) * (cz - o.z));
          if (dO <= o.r && dO < dTarget - 0.02) { shadowed = true; break; }
        }
        if (shadowed) continue;
        var d = dTarget * 10 + Math.sqrt((cx - p.x) * (cx - p.x) + (cz - p.z) * (cz - p.z)) * 0.15;
        if (d < bestD) { bestD = d; best = { x: cx, z: cz }; }
      }
    }
    if (!best) return null;
    window.ESApp.teleport(best.x, best.z);
    return best;
  }, id);
  if (!stand) return false;
  await page.waitForFunction(function (objId) {
    var el = document.querySelector('.es-label[data-id="' + objId + '"]');
    return !!(el && el.classList.contains('is-visible'));
  }, id, { timeout: 4000 }).catch(function () {});
  return true;
}

async function interact(page, id) {
  await gotoNear(page, id);
  const el = await page.$('.es-label[data-id="' + id + '"].is-visible');
  if (!el) return false;
  await el.click();
  await page.waitForTimeout(140);
  return true;
}

async function selectItem(page, itemId) {
  const chip = await page.$('.es-inv .es-item[data-item="' + itemId + '"]');
  if (!chip) return false;
  await chip.click();
  await page.waitForTimeout(80);
  const selected = await page.evaluate(function () { return window.ESUI.getSelectedItem(); });
  if (selected !== itemId) return false;
  const useBtn = await page.$('#es-held [data-held="use"]');
  if (!useBtn) return false;
  await useBtn.click();
  await page.waitForTimeout(60);
  return await page.evaluate(function () { return window.ESUI.isUsingItem(); });
}

async function skipCutscene(page) {
  await page.waitForSelector('#es-cutscene:not([hidden]) .es-cutscene-skip', { timeout: 2500 }).catch(function () {});
  const skip = await page.$('#es-cutscene:not([hidden]) .es-cutscene-skip');
  if (skip) { await skip.click(); await page.waitForTimeout(150); }
  await page.waitForFunction(function () {
    var c = document.getElementById('es-cutscene');
    return !c || c.hidden;
  }, null, { timeout: 4000 }).catch(function () {});
  await page.waitForTimeout(120);
}

async function closeModalIfAny(page) {
  await page.evaluate(function () {
    if (window.ESUI && window.ESUI.anyModalOpen()) window.ESUI.closeModal();
  });
  await page.waitForTimeout(80);
}

async function acceptGains(page) {
  for (let i = 0; i < 6; i++) {
    const btn = await page.$('#es-modal-root [data-gain-ok="1"]');
    if (!btn) return;
    await btn.click();
    await page.waitForTimeout(120);
  }
}

async function gainItems(page) {
  return await page.evaluate(function () {
    return Array.prototype.map.call(document.querySelectorAll('#es-modal-root .es-gain-item'), function (el) {
      return el.getAttribute('data-gain-item');
    });
  });
}

async function typeCode(page, code) {
  await page.waitForSelector('.es-keypad', { timeout: 3000 });
  for (const ch of String(code)) {
    await page.click('.es-key[data-key="' + ch + '"]');
    await page.waitForTimeout(40);
  }
  await page.click('.es-key[data-key="ok"]');
  await page.waitForTimeout(250);
}

async function clickOpts(page, ids) {
  await page.waitForSelector('.es-seq-opts', { timeout: 3000 });
  for (const id of ids) {
    await page.click('.es-seq-opt[data-opt="' + id + '"]');
    await page.waitForTimeout(70);
  }
  await page.waitForTimeout(200);
}

async function onlineExitLabel(page) {
  const info = await page.evaluate(function () {
    var cur = window.ESApp.currentExit();
    if (!cur) return null;
    window.ESApp.teleport(cur.ex.zone.x, cur.ex.zone.z);
    window.ESApp.updateExitPrompt();
    return { label: cur.label, unlocked: cur.unlocked };
  });
  await page.waitForTimeout(220);
  const btn = await page.$('[data-exit="go"]');
  const text = btn ? (await btn.textContent()).trim() : '';
  const hintEl = await page.$('#es-exit .es-exit-hint');
  const hint = hintEl ? (await hintEl.textContent()).trim() : '';
  return { info: info, hasBtn: !!btn, label: text, hint: hint };
}

async function clickExitBtn(page) {
  const btn = await page.$('[data-exit="go"]');
  if (!btn) return false;
  await btn.click();
  await page.waitForTimeout(350);
  return true;
}

async function run() {
  const server = await startServer();
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/escape-room/index.html?chapter=paper-bride';
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
  const host = await newClient(browser, 'host');
  const guest = await newClient(browser, 'guest');
  const hp = host.page, gp = guest.page;

  try {
    section('1. 落地页与联机面板');
    await hp.goto(base, { waitUntil: 'load' });
    await gp.goto(base, { waitUntil: 'load' });
    await hp.waitForSelector('.es-landing', { timeout: 10000 });
    await gp.waitForSelector('.es-landing', { timeout: 10000 });
    await hp.waitForSelector('#es-online-box [data-onact="create"]', { timeout: 6000 });
    await gp.waitForSelector('#es-online-box [data-onact="join"]', { timeout: 6000 });
    check(true, '两端落地页应显示联机面板');

    section('2. 创建房间');
    await hp.fill('#es-on-name', '房主甲');
    await hp.click('[data-onact="create"]');
    await hp.waitForSelector('.es-on-waiting .es-room-code', { timeout: 25000 });
    const code = (await hp.textContent('.es-on-waiting .es-room-code')).trim();
    check(/^\d{4}$/.test(code), '房间号应为 4 位数字，实际：' + code);
    const hostWaitTxt = await hp.textContent('.es-on-waiting');
    check(hostWaitTxt.indexOf('1/4') >= 0, '等待室应显示 1/4 人');
    check(await hp.$('.es-on-waiting [data-onact="start"]') !== null, '房主应看到开始探索按钮');
    await shot(hp, 'on-01-host-waiting.png');

    section('3. 成员加入房间');
    await gp.fill('#es-on-name', '队友乙');
    await gp.fill('#es-on-code', code);
    await gp.click('[data-onact="join"]');
    await gp.waitForSelector('.es-on-waiting .es-room-code', { timeout: 25000 });
    check((await gp.textContent('.es-on-waiting .es-room-code')).trim() === code, '成员应看到同一房间号');
    check(await gp.$('.es-on-waiting [data-onact="start"]') === null, '成员不应看到开始按钮');
    await hp.waitForFunction(function () {
      var el = document.querySelector('.es-on-waiting');
      return !!(el && /2\/4/.test(el.textContent));
    }, null, { timeout: 25000 });
    const guestSeats = await gp.textContent('.es-on-waiting .es-seats');
    check(guestSeats.indexOf('房主甲') >= 0 && guestSeats.indexOf('队友乙') >= 0, '等待室应显示两名座位，实际：' + guestSeats);
    await shot(gp, 'on-02-guest-waiting.png');

    section('4. 房主开始探索');
    await hp.click('.es-on-waiting [data-onact="start"]');
    await hp.waitForSelector('#es-hud:not([hidden])', { timeout: 25000 });
    await gp.waitForSelector('#es-hud:not([hidden])', { timeout: 25000 });
    await hp.waitForFunction(function () { return window.ESApp.online.active() && window.ESApp.getState(); }, null, { timeout: 10000 });
    await gp.waitForFunction(function () { return window.ESApp.online.active() && window.ESApp.getState(); }, null, { timeout: 10000 });
    check((await hp.textContent('#es-room-name')).trim() === '喜堂前厅', '房主应在 r1 喜堂前厅');
    check((await gp.textContent('#es-room-name')).trim() === '喜堂前厅', '成员应在 r1 喜堂前厅');
    const actors = await hp.evaluate(function () { return window.ESApp.actor; });
    const gActor = await gp.evaluate(function () { return window.ESApp.actor; });
    check(actors === 's0' && gActor === 's1', '两端 actor 应为 s0/s1，实际：' + actors + '/' + gActor);
    await gp.waitForFunction(function () { return document.querySelectorAll('#es-players .es-player-dot').length === 2; }, null, { timeout: 8000 }).catch(function () {});
    check(await gp.evaluate(function () { return document.querySelectorAll('#es-players .es-player-dot').length; }) === 2, 'HUD 应显示 2 名队友标记');
    await shot(hp, 'on-03-host-r1.png');

    section('5. 各自操作合并：拾取 → 点烛 → 开礼箱 → 开东厢门');
    check(await interact(hp, 'o_r1_matches'), '房主应能靠近并拾取洋火');
    await hp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 4000 });
    const hGainYh = await gainItems(hp);
    check(hGainYh.indexOf('yanghuo') >= 0, '房主拾取洋火应弹出获得道具弹窗，实际：' + JSON.stringify(hGainYh));
    await acceptGains(hp);
    await hp.evaluate(function () { window.ESApp.setSelectedItem(null); });
    await waitState(gp, function (s) { return s.taken.o_r1_matches && s.inventory.indexOf('yanghuo') >= 0; }, '成员收到洋火', 20000);
    check(true, '成员应收到房主拾取的洋火');
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    const gGainYh = await gainItems(gp);
    check(gGainYh.indexOf('yanghuo') >= 0, '成员应收到房主获得洋火的弹窗周知，实际：' + JSON.stringify(gGainYh));
    await acceptGains(gp);

    check(await selectItem(gp, 'yanghuo'), '成员应能选中洋火');
    await gotoNear(gp, 'o_r1_candle');
    await gp.click('.es-label[data-id="o_r1_candle"]');
    await gp.waitForSelector('#es-cutscene:not([hidden])', { timeout: 5000 }).catch(function () {});
    await skipCutscene(gp);
    await waitState(hp, function (s) { return s.solved.p1_1 && s.flags.r1_candle_lit; }, '房主收到点烛结果', 20000);
    await skipCutscene(hp);
    const gsAfterCandle = await waitState(gp, function (s) { return s.solved.p1_1 && s.flags.r1_candle_lit; }, '成员点烛结果', 10000);
    check(gsAfterCandle.inventory.indexOf('yanghuo') >= 0, '洋火不应被消耗');
    await gp.evaluate(function () { window.ESApp.setSelectedItem(null); });

    await gotoNear(hp, 'o_r1_box');
    await hp.click('.es-label[data-id="o_r1_box"]');
    await gp.waitForSelector('#es-modal-root .es-modal.is-watch[data-watch="1"]', { timeout: 10000 });
    const watchBox = await gp.evaluate(function () {
      var m = document.querySelector('#es-modal-root .es-modal.is-watch[data-watch="1"]');
      var banner = m.querySelector('[data-watch-banner]');
      var keys = Array.prototype.slice.call(m.querySelectorAll('.es-key'));
      return {
        title: (m.querySelector('.es-modal-title') || {}).textContent || '',
        banner: banner ? banner.textContent : '',
        keysDisabled: keys.length > 0 && keys.every(function (k) { return k.disabled; })
      };
    });
    check(watchBox.title.indexOf('礼箱') >= 0, '成员应自动弹出礼箱观战弹窗，实际标题：' + watchBox.title);
    check(/观战中/.test(watchBox.banner) && watchBox.banner.indexOf('房主甲') >= 0, '观战弹窗应显示发起人横幅，实际：' + watchBox.banner);
    check(watchBox.keysDisabled, '观战弹窗的密码键应禁用，观战者不能代为操作');
    await shot(gp, 'on-watch-code.png');

    await hp.click('#es-modal-root .es-modal-close');
    await waitState(hp, function (s) { return !s.puzzle; }, '房主取消礼箱会话', 10000);
    await gp.waitForFunction(function () { return !document.querySelector('#es-modal-root .es-modal.is-watch'); }, null, { timeout: 10000 });
    check((await stateOf(gp)).puzzle === null, '发起人关闭弹窗后两端会话应清空，成员观战弹窗关闭');

    await hp.click('.es-label[data-id="o_r1_box"]');
    await gp.waitForSelector('#es-modal-root .es-modal.is-watch[data-watch="1"]', { timeout: 10000 });
    await hp.click('.es-key[data-key="1"]');
    await hp.waitForTimeout(80);
    await hp.click('.es-key[data-key="0"]');
    await gp.waitForFunction(function () {
      var d = document.querySelector('#es-modal-root .es-modal.is-watch [data-code-display]');
      return !!(d && /10/.test(d.textContent));
    }, null, { timeout: 10000 });
    const mirrorCode = await gp.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#es-modal-root .es-modal.is-watch [data-code-display] span'), function (s) { return s.textContent; }).join('');
    });
    check(mirrorCode === '10··', '观战弹窗应实时镜像房主输入进度，实际：' + mirrorCode);

    await gp.click('#es-modal-root .es-modal.is-watch [data-close]');
    await gp.waitForTimeout(200);
    check(!(await gp.$('#es-modal-root .es-modal.is-watch')), '观战者可手动关闭观战弹窗');
    await hp.click('.es-key[data-key="2"]');
    await waitState(gp, function (s) { return !!(s.puzzle && s.puzzle.draft && s.puzzle.draft.input === '102'); }, '成员收到草稿 102', 8000);
    await gp.waitForTimeout(250);
    check(!(await gp.$('#es-modal-root .es-modal.is-watch')), '关闭后同一会话不再自动弹出观战弹窗');

    await gotoNear(gp, 'o_r1_box');
    await gp.click('.es-label[data-id="o_r1_box"]');
    await gp.waitForSelector('#es-modal-root .es-modal.is-watch[data-watch="1"]', { timeout: 4000 });
    const forcedCode = await gp.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#es-modal-root .es-modal.is-watch [data-code-display] span'), function (s) { return s.textContent; }).join('');
    });
    check(forcedCode === '102·', '再次点击同一机关应强制重开观战并带上当前草稿，实际：' + forcedCode);

    await hp.click('.es-key[data-key="clear"]');
    await typeCode(hp, '1023');
    await hp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 4000 });
    await acceptGains(hp);
    await waitState(gp, function (s) { return s.solved.p1_2 && s.inventory.indexOf('tongyaoshi') >= 0; }, '成员收到礼箱结果', 20000);
    check(true, '成员应收到礼箱的解谜结果与铜钥匙');
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    check(!(await gp.$('#es-modal-root .es-modal.is-watch')), '结果优先：观战弹窗应先收起，再展示获得道具弹窗');
    const gGainBox = await gainItems(gp);
    check(gGainBox.indexOf('tongyaoshi') >= 0 && gGainBox.indexOf('hunyue_shang') >= 0, '成员应收到礼箱道具的弹窗周知，实际：' + JSON.stringify(gGainBox));
    await acceptGains(gp);

    check(await selectItem(gp, 'tongyaoshi'), '成员应能选中铜钥匙');
    await gotoNear(gp, 'o_r1_door');
    await gp.click('.es-label[data-id="o_r1_door"]');
    await waitState(hp, function (s) { return s.flags.r1_door_open; }, '房主收到开门结果', 20000);
    await waitState(gp, function (s) { return s.flags.r1_door_open && s.inventory.indexOf('tongyaoshi') < 0; }, '成员开门结果', 10000);
    await gp.evaluate(function () { window.ESApp.setSelectedItem(null); });

    section('6. 全员到门口同意后进入 R2');
    await closeModalIfAny(hp);
    await closeModalIfAny(gp);
    const hx = await onlineExitLabel(hp);
    check(hx.hasBtn && hx.label === '同意前往（0/2）', '房主门口按钮应显示 同意前往（0/2），实际：' + hx.label);
    check(hx.info && hx.info.unlocked, '东厢出口应已解锁');
    await clickExitBtn(hp);
    const hAfterVote = await waitState(hp, function (s) { return !!(s.vote && s.vote.votes && s.vote.votes.s0); }, '房主投票写入', 8000);
    check(hAfterVote.room === 'r1', '仅房主同意时不应离开 r1');
    check(hAfterVote.vote.votes.s1 !== true, '投票中不应包含成员票');
    await hp.waitForTimeout(300);
    const hLabel2 = await hp.evaluate(function () {
      var cur = window.ESApp.currentExit();
      window.ESApp.teleport(cur.ex.zone.x, cur.ex.zone.z);
      window.ESApp.updateExitPrompt();
      return true;
    });
    await hp.waitForTimeout(250);
    const hExitBtnTxt = await hp.textContent('[data-exit="go"]').catch(function () { return ''; });
    check(hExitBtnTxt.indexOf('已同意 · 等待队友（1/2）') >= 0, '房主投票后按钮应显示 已同意 · 等待队友（1/2），实际：' + hExitBtnTxt);
    await shot(hp, 'on-04-host-voted.png');

    await waitState(gp, function (s) { return !!(s.vote && s.vote.votes && s.vote.votes.s0); }, '成员收到房主投票', 15000);
    const gx = await onlineExitLabel(gp);
    check(gx.hasBtn && gx.label === '同意前往（1/2）', '成员门口按钮应显示 同意前往（1/2），实际：' + gx.label);
    await clickExitBtn(gp);
    await waitState(hp, function (s) { return s.room === 'r2' && !s.vote; }, '房主进入 r2', 25000);
    const gR2 = await waitState(gp, function (s) { return s.room === 'r2' && !s.vote; }, '成员进入 r2', 25000);
    check(gR2.roomSeq >= 2 && gR2.flags.visited_r2 === true, '进入 r2 后 roomSeq/visited 应正确，实际 roomSeq=' + gR2.roomSeq);
    await hp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '东厢·新娘闺房'; }, null, { timeout: 10000 });
    await gp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '东厢·新娘闺房'; }, null, { timeout: 10000 });
    check(await hp.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r2', '房主引擎应切到 r2');
    check(await gp.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r2', '成员引擎应切到 r2');
    await shot(hp, 'on-05-host-r2.png');

    section('6b. 全员同意返回 R1，再回 R2');
    await hp.evaluate(function () { window.ESApp.teleport(0, 4.25); window.ESApp.updateExitPrompt(); });
    await hp.waitForTimeout(250);
    const bLabelH = await hp.textContent('[data-exit="go"]').catch(function () { return ''; });
    check(bLabelH.indexOf('同意返回（0/2）') >= 0, '房主 R2 返回按钮应为 同意返回（0/2），实际：' + bLabelH);
    await clickExitBtn(hp);
    await waitState(hp, function (s) { return !!(s.vote && s.vote.to === 'r1' && s.vote.votes && s.vote.votes.s0); }, '房主 R2 返回投票', 8000);
    await waitState(gp, function (s) { return !!(s.vote && s.vote.to === 'r1' && s.vote.votes && s.vote.votes.s0); }, '成员收到房主返回投票', 15000);
    await gp.evaluate(function () { window.ESApp.teleport(0, 4.25); window.ESApp.updateExitPrompt(); });
    await gp.waitForTimeout(300);
    const bLabelG = await gp.textContent('[data-exit="go"]').catch(function () { return ''; });
    check(bLabelG.indexOf('同意返回（1/2）') >= 0, '成员 R2 返回按钮应为 同意返回（1/2），实际：' + bLabelG);
    await clickExitBtn(gp);
    await waitState(hp, function (s) { return s.room === 'r1' && !s.vote; }, '房主返回 r1', 25000);
    await waitState(gp, function (s) { return s.room === 'r1' && !s.vote; }, '成员返回 r1', 25000);
    await hp.waitForFunction(function () { return window.ESEngine.getSceneKey() === 'r1'; }, null, { timeout: 8000 });
    await gp.waitForFunction(function () { return window.ESEngine.getSceneKey() === 'r1'; }, null, { timeout: 8000 });
    check(true, '全员同意后返回 R1');
    await closeModalIfAny(hp); await closeModalIfAny(gp);
    const backFwdH = await onlineExitLabel(hp);
    check(backFwdH.hasBtn && backFwdH.label === '同意前往（0/2）', '返回 R1 后东厢出口应显示 同意前往（0/2），实际：' + backFwdH.label);
    await clickExitBtn(hp);
    await waitState(hp, function (s) { return !!(s.vote && s.vote.to === 'r2' && s.vote.votes && s.vote.votes.s0); }, '房主再进 R2 投票', 8000);
    await waitState(gp, function (s) { return !!(s.vote && s.vote.to === 'r2' && s.vote.votes && s.vote.votes.s0); }, '成员收到再进 R2 投票', 15000);
    const backFwdG = await onlineExitLabel(gp);
    check(backFwdG.hasBtn && backFwdG.label === '同意前往（1/2）', '成员 R1 出口应显示 同意前往（1/2），实际：' + backFwdG.label);
    await clickExitBtn(gp);
    await waitState(hp, function (s) { return s.room === 'r2' && !s.vote; }, '房主回到 r2', 25000);
    await waitState(gp, function (s) { return s.room === 'r2' && !s.vote; }, '成员回到 r2', 25000);
    await hp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '东厢·新娘闺房'; }, null, { timeout: 10000 });
    await gp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '东厢·新娘闺房'; }, null, { timeout: 10000 });
    check(true, '全员同意后回到 R2');

    section('7. 成员刷新后恢复对局');
    await gp.reload({ waitUntil: 'load' });
    await gp.waitForSelector('#es-hud:not([hidden])', { timeout: 25000 });
    const gRestored = await waitState(gp, function (s) { return s.room === 'r2' && s.flags.r1_door_open && s.solved.p1_2; }, '刷新恢复 r2 状态', 20000);
    check(await gp.evaluate(function () { return window.ESApp.online.active(); }), '刷新后仍应处于联机对局');
    check(gRestored.inventory.indexOf('yanghuo') >= 0, '刷新后背包应保留洋火');
    await gp.waitForFunction(function () { return window.ESEngine.getSceneKey() === 'r2'; }, null, { timeout: 8000 }).catch(function () {});
    check(await gp.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r2', '刷新后引擎应加载 r2');

    section('8. R2 东厢：双人分工解谜并进入 R3');
    await gotoNear(hp, 'o_r2_screens');
    await hp.click('.es-label[data-id="o_r2_screens"]');
    await gp.waitForSelector('#es-modal-root .es-modal.is-watch[data-watch="1"]', { timeout: 10000 });
    const watchScreens = await gp.evaluate(function () {
      var m = document.querySelector('#es-modal-root .es-modal.is-watch[data-watch="1"]');
      var opts = Array.prototype.slice.call(m.querySelectorAll('.es-seq-opt'));
      return {
        title: (m.querySelector('.es-modal-title') || {}).textContent || '',
        optsDisabled: opts.length > 0 && opts.every(function (b) { return b.disabled; })
      };
    });
    check(watchScreens.title.indexOf('四季绣屏') >= 0, '成员应自动弹出四季绣屏观战弹窗，实际标题：' + watchScreens.title);
    check(watchScreens.optsDisabled, '观战弹窗的排序选项应禁用');
    await hp.click('.es-seq-opt[data-opt="chun"]');
    await hp.waitForTimeout(70);
    await hp.click('.es-seq-opt[data-opt="xia"]');
    await gp.waitForFunction(function () {
      return document.querySelectorAll('#es-modal-root .es-modal.is-watch .es-trail-chip').length === 2;
    }, null, { timeout: 10000 });
    const mirrorTrail = await gp.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#es-modal-root .es-modal.is-watch .es-trail-chip'), function (c) { return c.textContent; }).join('|');
    });
    check(mirrorTrail === '春桃|夏荷', '观战弹窗应镜像房主已选顺序，实际：' + mirrorTrail);
    await gp.click('#es-modal-root .es-modal.is-watch [data-close]');
    await gp.waitForTimeout(200);
    check(!(await gp.$('#es-modal-root .es-modal.is-watch')), '成员可手动关闭排序观战弹窗');
    await hp.click('.es-seq-opt[data-opt="qiu"]');
    await waitState(gp, function (s) { return !!(s.puzzle && s.puzzle.draft && s.puzzle.draft.seq && s.puzzle.draft.seq.length === 3); }, '成员收到第三项草稿', 8000);
    await gp.waitForTimeout(250);
    check(!(await gp.$('#es-modal-root .es-modal.is-watch')), '关闭排序观战后同一会话不再自动重开');
    await hp.click('.es-seq-opt[data-opt="dong"]');
    await acceptGains(hp);
    await skipCutscene(hp);
    await waitState(gp, function (s) { return s.solved.p2_1 && s.inventory.indexOf('yinjiandao') >= 0; }, '成员收到四季绣屏结果', 20000);
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    await acceptGains(gp);
    await skipCutscene(gp);

    await gotoNear(gp, 'o_r2_box');
    await gp.click('.es-label[data-id="o_r2_box"]');
    await hp.waitForSelector('#es-modal-root .es-modal.is-watch[data-watch="1"]', { timeout: 10000 });
    const hWatchDresser = await hp.evaluate(function () {
      var m = document.querySelector('#es-modal-root .es-modal.is-watch[data-watch="1"]');
      var banner = m.querySelector('[data-watch-banner]');
      return ((m.querySelector('.es-modal-title') || {}).textContent || '') + '|' + (banner ? banner.textContent : '');
    });
    check(hWatchDresser.indexOf('妆奁') >= 0 && hWatchDresser.indexOf('队友乙') >= 0, '房主应自动弹出成员发起的妆奁观战弹窗，实际：' + hWatchDresser);
    await typeCode(gp, '0707');
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 4000 });
    await acceptGains(gp);
    await waitState(hp, function (s) { return s.solved.p2_2 && s.inventory.indexOf('yinzai') >= 0; }, '房主收到妆奁结果', 20000);
    await hp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    check(!(await hp.$('#es-modal-root .es-modal.is-watch')), '结果优先：房主观战弹窗应先收起再展示道具');
    const hGainDresser = await gainItems(hp);
    check(hGainDresser.indexOf('yinzai') >= 0, '房主应收到成员解妆奁所得道具的弹窗周知，实际：' + JSON.stringify(hGainDresser));
    await acceptGains(hp);

    check(await selectItem(hp, 'yinjiandao'), '房主应能选中银剪刀');
    await gotoNear(hp, 'o_r2_chest');
    await hp.click('.es-label[data-id="o_r2_chest"]');
    await acceptGains(hp);
    await skipCutscene(hp);
    await waitState(gp, function (s) { return s.solved.p2_3 && s.flags.r2_door_open; }, '成员收到开门结果', 20000);
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    await acceptGains(gp);
    await skipCutscene(gp);
    await hp.evaluate(function () { window.ESApp.setSelectedItem(null); });

    const r2h = await onlineExitLabel(hp);
    check(r2h.hasBtn && r2h.label === '同意前往（0/2）', 'R2 出口按钮应为 同意前往（0/2），实际：' + r2h.label);
    await clickExitBtn(hp);
    await waitState(hp, function (s) { return !!(s.vote && s.vote.votes && s.vote.votes.s0); }, '房主 R2 投票', 8000);
    await waitState(gp, function (s) { return !!(s.vote && s.vote.votes && s.vote.votes.s0); }, '成员收到房主 R2 投票', 15000);
    const r2g = await onlineExitLabel(gp);
    check(r2g.hasBtn && r2g.label === '同意前往（1/2）', '成员 R2 出口按钮应为 同意前往（1/2），实际：' + r2g.label);
    await clickExitBtn(gp);
    await waitState(hp, function (s) { return s.room === 'r3' && !s.vote; }, '房主进入 r3', 25000);
    await waitState(gp, function (s) { return s.room === 'r3' && !s.vote; }, '成员进入 r3', 25000);
    await hp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '西厢·纸扎工坊'; }, null, { timeout: 10000 });
    await gp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '西厢·纸扎工坊'; }, null, { timeout: 10000 });
    check(true, '全员同意后进入 R3');

    section('9. R3 工坊：工序 → 点睛 → 单人夹道占位与释放 → 进入 R4');
    await gotoNear(hp, 'o_r3_bench');
    await hp.click('.es-label[data-id="o_r3_bench"]');
    await gp.waitForSelector('#es-modal-root .es-modal.is-watch[data-watch="1"]', { timeout: 10000 });
    const watchBench = await gp.evaluate(function () {
      var m = document.querySelector('#es-modal-root .es-modal.is-watch[data-watch="1"]');
      return (m.querySelector('.es-modal-title') || {}).textContent || '';
    });
    check(watchBench.indexOf('扎纸工序') >= 0, '成员应自动弹出工序料箱观战弹窗，实际标题：' + watchBench);
    await clickOpts(hp, ['xuanzhi', 'zhagu', 'huzhi', 'caihui', 'dianjing']);
    await acceptGains(hp);
    await waitState(gp, function (s) { return s.solved.p3_1 && s.inventory.indexOf('zhusha') >= 0; }, '成员收到工序料箱结果', 20000);
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    check(!(await gp.$('#es-modal-root .es-modal.is-watch')), '结果优先：工序观战弹窗应先收起再展示获得道具');
    await acceptGains(gp);

    check(await selectItem(gp, 'zhusha'), '成员应能选中朱砂笔');
    await gotoNear(gp, 'o_r3_guard');
    await gp.click('.es-label[data-id="o_r3_guard"]');
    await skipCutscene(gp);
    await waitState(hp, function (s) { return s.solved.p3_2 && s.flags.r3_guard_moved; }, '房主收到点睛结果', 20000);
    await skipCutscene(hp);
    await gp.evaluate(function () { window.ESApp.setSelectedItem(null); });

    await hp.waitForFunction(function () {
      var el = document.querySelector('.es-label[data-id="o_r3_passage"]');
      return !!(el && el.classList.contains('is-visible'));
    }, null, { timeout: 6000 }).catch(function () {});
    check(await interact(hp, 'o_r3_passage'), '房主应能进入纸扎夹道');
    const soloState = await waitState(hp, function (s) { return s.solo && s.solo.scene === 'r3_passage' && s.solo.by === 's0'; }, '房主夹道 solo', 10000);
    check(soloState.solo.by === 's0' && soloState.soloSeq >= 1, 'solo 应归房主 s0 且 soloSeq 递增');
    await hp.waitForFunction(function () { return window.ESEngine.getSceneKey() === 'r3_passage'; }, null, { timeout: 8000 });
    check(await hp.evaluate(function () { var b = document.getElementById('es-solo-banner'); return !!(b && !b.hidden); }), '夹道内应显示单人横幅');
    const gSolo = await waitState(gp, function (s) { return s.solo && s.solo.by === 's0'; }, '成员收到夹道占用', 20000);
    check(gSolo.room === 'r3' && await gp.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r3', '成员应留在 r3');
    const gOccupied = await gp.evaluate(function () {
      var before = JSON.parse(JSON.stringify(window.ESApp.getState()));
      window.ESApp.online.dispatchLocal({ type: 'interact', id: 'o_r3_passage' });
      var after = window.ESApp.getState();
      return { sameSolo: !!(after.solo && after.solo.by === before.solo.by), by: after.solo && after.solo.by };
    });
    check(gOccupied.sameSolo && gOccupied.by === 's0', '成员无法再次进入已被占用的夹道');
    await shot(hp, 'on-06-host-passage.png');

    check(await selectItem(hp, 'yinzai'), '房主应能选中银簪');
    await gotoNear(hp, 'o_r3p_box');
    await hp.click('.es-label[data-id="o_r3p_box"]');
    await acceptGains(hp);
    await waitState(gp, function (s) { return s.solved.p3_3 && s.inventory.indexOf('changmingsuo') >= 0; }, '成员收到撬匣结果', 20000);
    await gp.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 5000 });
    await acceptGains(gp);
    await hp.evaluate(function () { window.ESApp.setSelectedItem(null); });

    const hLeave = await onlineExitLabel(hp);
    check(hLeave.hasBtn && hLeave.label === '离开夹道', '夹道出口应为 离开夹道，实际：' + hLeave.label);
    await clickExitBtn(hp);
    await waitState(hp, function (s) { return !s.solo && s.room === 'r3'; }, '房主离开夹道', 10000);
    await waitState(gp, function (s) { return !s.solo && s.room === 'r3'; }, '成员收到夹道释放', 20000);
    await hp.waitForFunction(function () { return window.ESEngine.getSceneKey() === 'r3'; }, null, { timeout: 8000 });
    check(true, '夹道释放后两端回到 r3');

    await closeModalIfAny(hp);
    await closeModalIfAny(gp);
    const r3h = await onlineExitLabel(hp);
    check(r3h.hasBtn && r3h.label === '同意前往（0/2）', 'R3 出口按钮应为 同意前往（0/2），实际：' + r3h.label);
    await clickExitBtn(hp);
    await waitState(hp, function (s) { return !!(s.vote && s.vote.votes && s.vote.votes.s0); }, '房主 R3 投票', 8000);
    await waitState(gp, function (s) { return !!(s.vote && s.vote.votes && s.vote.votes.s0); }, '成员收到房主 R3 投票', 15000);
    const r3g = await onlineExitLabel(gp);
    check(r3g.hasBtn && r3g.label === '同意前往（1/2）', '成员 R3 出口按钮应为 同意前往（1/2），实际：' + r3g.label);
    await clickExitBtn(gp);
    await waitState(hp, function (s) { return s.room === 'r4' && !s.vote; }, '房主进入 r4', 25000);
    await waitState(gp, function (s) { return s.room === 'r4' && !s.vote; }, '成员进入 r4', 25000);
    await hp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '祠堂·佛堂'; }, null, { timeout: 10000 });
    await gp.waitForFunction(function () { return document.getElementById('es-room-name').textContent.trim() === '祠堂·佛堂'; }, null, { timeout: 10000 });
    check(true, '全员同意后进入 R4 祠堂');

    section('10. 房主离开后房间关闭、成员回到落地页');
    await hp.evaluate(function () { return window.ESOnline.leave(); });
    await hp.waitForSelector('.es-landing #es-online-box [data-onact="create"]', { timeout: 15000 });
    check(await hp.evaluate(function () { return !window.ESApp.online.active(); }), '房主离开后应回到落地页');
    await gp.waitForSelector('.es-landing', { timeout: 25000 });
    await gp.waitForFunction(function () { return !window.ESApp.online.active(); }, null, { timeout: 10000 });
    check(await gp.evaluate(function () { return !window.ESApp.isPlaying(); }), '房间关闭后成员应退出对局');
    await gp.waitForSelector('#es-online-box [data-onact="create"]', { timeout: 10000 });
    await shot(gp, 'on-07-guest-closed.png');
  } catch (err) {
    check(false, '异常：' + (err && err.message ? err.message.split('\n').slice(0, 4).join(' | ') : err));
    try { await shot(hp, 'on-failure-host.png'); } catch (e) {}
    try { await shot(gp, 'on-failure-guest.png'); } catch (e) {}
  }

  try { await host.ctx.close(); } catch (e) {}
  try { await guest.ctx.close(); } catch (e) {}
  try { await browser.close(); } catch (e) {}
  try { server.close(); } catch (e) {}

  section('11. 运行期问题检查');
  check(problems.length === 0, '运行期不应有报错，实际：' + problems.slice(0, 8).join(' || '));

  console.log('\n———— 结果 ————');
  console.log('通过 ' + (checks - failures.length) + ' / ' + checks + ' 项检查');
  if (failures.length) {
    console.log('失败 ' + failures.length + ' 项：');
    failures.forEach(function (f) { console.log(' - ' + f); });
    process.exit(1);
  }
  console.log('全部通过 ✓');
}

run().catch(function (e) {
  console.error(e);
  process.exit(1);
});
