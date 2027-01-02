#!/usr/bin/env node
'use strict';

/**
 * 密室逃脱 · 纸新娘 单人 E2E
 * 自带静态服务器，用 Playwright（移动视口）走完整章节：R1 喜堂前厅 → R2 东厢 → R3 西厢工坊/夹道 → R4 祠堂 → R5 喜堂 → 结算。
 * 用法：node escape-room/test-e2e.js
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
function check(cond, msg) {
  checks++;
  if (!cond) { failures.push(msg); console.log('  ✗ ' + msg); }
}
function section(name) { console.log('\n' + name); }

async function shot(page, name) {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: false });
}

async function noOverflow(page, label) {
  const res = await page.evaluate(function () {
    return { doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth };
  });
  check(res.doc <= res.win + 1 && res.body <= res.win + 1, label + ' 不应横向溢出（doc=' + res.doc + ', win=' + res.win + '）');
}

async function appEval(page, fn, arg) { return await page.evaluate(fn, arg); }

async function stateOf(page) {
  return await page.evaluate(function () {
    var s = window.ESApp && window.ESApp.getState && window.ESApp.getState();
    return s ? JSON.parse(JSON.stringify(s)) : null;
  });
}

async function gotoNear(page, id) {
  // 把角色传送到目标物体附近（测试专用），并等待靠近标签出现
  const stand = await page.evaluate(function (objId) {
    var eng = window.ESEngine;
    var a = eng.getAnchorOf(objId);
    if (!a) return null;
    var state = window.ESApp.getState();
    var scene = window.ESState.viewerScene(state, 'local');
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
        var d = dTarget * 10 +
                Math.sqrt((cx - p.x) * (cx - p.x) + (cz - p.z) * (cz - p.z)) * 0.15;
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
  const sel = '.es-label[data-id="' + id + '"].is-visible';
  const el = await page.$(sel);
  if (!el) return false;
  await el.click();
  await page.waitForTimeout(120);
  return true;
}

async function pickItem(page, itemId) {
  const chip = await page.$('.es-inv .es-item[data-item="' + itemId + '"]');
  if (!chip) return false;
  await chip.click();
  await page.waitForTimeout(80);
  return await page.evaluate(function () { return window.ESUI.getSelectedItem(); }) === itemId;
}

async function selectItem(page, itemId) {
  if (!(await pickItem(page, itemId))) return false;
  const useBtn = await page.$('#es-held [data-held="use"]');
  if (!useBtn) return false;
  await useBtn.click();
  await page.waitForTimeout(60);
  return await page.evaluate(function () { return window.ESUI.isUsingItem(); });
}

async function skipCutscene(page) {
  await page.waitForSelector('#es-cutscene:not([hidden]) .es-cutscene-skip', { timeout: 4000 }).catch(function () {});
  const skip = await page.$('#es-cutscene:not([hidden]) .es-cutscene-skip');
  if (skip) { await skip.click(); await page.waitForTimeout(150); }
  await page.waitForFunction(function () {
    var c = document.getElementById('es-cutscene');
    return !c || c.hidden;
  }, null, { timeout: 4000 }).catch(function () {});
  await page.waitForTimeout(120);
}

async function enterExit(page) {
  // 走到出口区域并点击“前往”按钮
  const ok = await page.evaluate(function () {
    var cur = window.ESApp.currentExit();
    if (!cur) return null;
    window.ESApp.teleport(cur.ex.zone.x, cur.ex.zone.z);
    window.ESApp.updateExitPrompt();
    return { label: cur.label, unlocked: cur.unlocked };
  });
  if (!ok) return null;
  await page.waitForTimeout(180);
  await page.waitForSelector('[data-exit="go"]', { timeout: 3000 }).catch(function () {});
  return ok;
}

async function clickExit(page) {
  const info = await enterExit(page);
  if (!info) return false;
  const btn = await page.$('[data-exit="go"]');
  if (!btn) return false;
  await btn.click();
  await page.waitForTimeout(400);
  return true;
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

async function placeMap(page, pairs) {
  await page.waitForSelector('.es-place-slots', { timeout: 3000 });
  for (const [slot, chip] of pairs) {
    await page.click('.es-chip-btn[data-chip="' + chip + '"]');
    await page.waitForTimeout(60);
    await page.click('.es-slot[data-slot="' + slot + '"]');
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(220);
}

async function lightsPress(page, indices) {
  await page.waitForSelector('.es-lamps', { timeout: 3000 });
  for (const i of indices) {
    await page.click('.es-lamp[data-lamp="' + i + '"]');
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(220);
}

async function run() {
  const server = await startServer();
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/escape-room/index.html?chapter=paper-bride';
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true
  });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', function (e) { problems.push('pageerror: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') problems.push('console.error: ' + m.text()); });
  page.on('response', function (r) { if (r.status() >= 400) problems.push('HTTP ' + r.status() + ' ' + r.url()); });
  page.on('requestfailed', function (r) { problems.push('requestfailed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)); });

  try {
    section('1. 启动与落地页');
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.es-landing', { timeout: 8000 });
    await page.waitForTimeout(500);
    check(await page.$('.es-landing-title') !== null, '落地页应有标题');
    const titleText = await page.textContent('.es-landing-title');
    check(titleText && titleText.indexOf('纸新娘') >= 0, '标题应为纸新娘，实际：' + titleText);
    await noOverflow(page, '落地页');
    await shot(page, '01-landing.png');

    section('2. 新游戏进入 R1');
    await page.click('[data-act="new"]');
    await page.waitForSelector('#es-hud:not([hidden])', { timeout: 6000 });
    await page.waitForFunction(function () { return window.ESApp && window.ESApp.isPlaying(); }, null, { timeout: 4000 });
    await page.waitForTimeout(700);
    const s0 = await stateOf(page);
    check(s0 && s0.room === 'r1', '起始房间应为 r1，实际：' + (s0 && s0.room));
    check(s0 && s0.inventory.indexOf('xitie') >= 0, '初始应有喜帖');
    check(await page.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r1', '引擎应加载 r1 场景');
    await noOverflow(page, 'R1 HUD');
    await shot(page, '02-r1-start.png');

    section('3. R1：拾取洋火（获得弹窗）→ 道具交互（查看/使用/放下）→ 点燃红烛（过场）→ 中堂画显字');
    check(await interact(page, 'o_r1_matches'), '应能靠近并拾取洋火');
    await page.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 3000 });
    const gainYh = await gainItems(page);
    check(gainYh.length === 1 && gainYh[0] === 'yanghuo', '拾取洋火应弹出获得道具弹窗，实际：' + JSON.stringify(gainYh));
    await acceptGains(page);
    check(!(await page.evaluate(function () { return window.ESUI.anyModalOpen(); })), '收下后获得道具弹窗应关闭');
    let st = await stateOf(page);
    check(st.inventory.indexOf('yanghuo') >= 0 && st.taken.o_r1_matches, '拾取洋火后背包与 taken 应更新');
    check(await page.evaluate(function () { return !document.querySelector('.es-inv .es-item[data-item="yanghuo"]') ? false : true; }), '背包应显示洋火');

    // 底部只展示可使用道具；线索/信物折叠到「线索」面板，点开直接看详情
    check(await page.evaluate(function () { return !!document.querySelector('.es-inv .es-item[data-item="yanghuo"]'); }), '底部道具栏应显示可使用道具洋火');
    check(await page.evaluate(function () { return !document.querySelector('.es-inv .es-item[data-item="xitie"]'); }), '线索类喜帖不应占用底部道具栏');
    check(await page.evaluate(function () {
      var b = document.getElementById('es-inv-info');
      return !!b && !b.hidden && document.getElementById('es-inv-info-count').textContent === '1';
    }), '线索按钮应显示折叠数量 1');
    await page.click('#es-inv-info');
    await page.waitForTimeout(150);
    check(await page.evaluate(function () {
      return !!document.querySelector('#es-modal-root [data-info-item="xitie"]') &&
        !document.querySelector('#es-modal-root [data-info-item="yanghuo"]');
    }), '线索面板应分组展示折叠的线索与信物');
    await page.click('#es-modal-root [data-info-item="xitie"]');
    await page.waitForTimeout(150);
    check(await page.evaluate(function () { return window.ESUI.anyModalOpen(); }), '点击线索应直接打开详情弹窗');
    check(await page.evaluate(function () {
      return !document.querySelector('#es-modal-root [data-item-act]') &&
        !document.querySelector('#es-modal-root .es-modal-actions') &&
        !!document.querySelector('#es-modal-root [data-close="1"]');
    }), '详情弹窗不应有底部放下/关闭按钮，仅保留右上角关闭');
    check(await page.evaluate(function () { return window.ESUI.getSelectedItem() === null; }), '查看线索不应进入手持状态');
    check(await page.evaluate(function () {
      var b = document.querySelector('#es-modal-root .es-backdrop');
      var m = document.querySelector('#es-modal-root .es-modal');
      return !!b && b.classList.contains('no-anim') &&
        getComputedStyle(b).animationName === 'none' &&
        getComputedStyle(m).animationName === 'none';
    }), '从线索面板打开详情不应有渐入动画');
    await page.click('#es-modal-root [data-close="1"]');
    await page.waitForTimeout(150);
    check(await page.evaluate(function () {
      return !!document.querySelector('#es-modal-root [data-info-item="xitie"]') &&
        document.querySelector('#es-modal-root .es-modal-title').textContent === '线索与信物';
    }), '关闭线索详情后应返回线索与信物面板');
    check(await page.evaluate(function () {
      var b = document.querySelector('#es-modal-root .es-backdrop');
      var m = document.querySelector('#es-modal-root .es-modal');
      return !!b && b.classList.contains('no-anim') &&
        getComputedStyle(b).animationName === 'none' &&
        getComputedStyle(m).animationName === 'none';
    }), '从详情返回线索面板不应有渐入动画');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check(!(await page.evaluate(function () { return window.ESUI.anyModalOpen(); })), 'Esc 应关闭线索与信物面板');

    // 可用道具：选中 → 使用（切换）→ 取消 → 再点道具放下
    check(await pickItem(page, 'yanghuo'), '应能选中洋火');
    check(await page.evaluate(function () { return !!document.querySelector('#es-held [data-held="use"]'); }), '可用道具应显示使用按钮');
    await page.click('#es-held [data-held="use"]');
    await page.waitForTimeout(80);
    check(await page.evaluate(function () { return window.ESUI.isUsingItem(); }), '点使用后应进入使用中状态');
    const useBtnTxt = (await page.textContent('#es-held [data-held="use"]')).trim();
    check(useBtnTxt === '取消', '使用中按钮应变为取消，实际：' + useBtnTxt);
    await page.click('#es-held [data-held="use"]');
    await page.waitForTimeout(80);
    check(await page.evaluate(function () { return !window.ESUI.isUsingItem() && window.ESUI.getSelectedItem() === 'yanghuo'; }), '取消使用后应保留选中');
    await page.click('.es-inv .es-item[data-item="yanghuo"]');
    await page.waitForTimeout(100);
    check(await page.evaluate(function () { return window.ESUI.getSelectedItem() === null; }), '再次点击洋火应放下');

    // 未选道具时直接点蜡烛给线索
    await gotoNear(page, 'o_r1_candle');
    await page.click('.es-label[data-id="o_r1_candle"]');
    await page.waitForTimeout(200);
    check(await page.evaluate(function () { return window.ESUI.anyModalOpen(); }), '未选道具点红烛应给出线索弹窗');
    await closeModalIfAny(page);
    // 已选中但未使用：点线索照常阅读
    check(await pickItem(page, 'yanghuo'), '应能选中洋火');
    await page.click('.es-label[data-id="o_r1_candle"]');
    await page.waitForTimeout(200);
    check(await page.evaluate(function () { return window.ESUI.anyModalOpen(); }), '已选中但未使用时点红烛应给出线索弹窗');
    await closeModalIfAny(page);
    // 使用中点击线索：不读线索，只提示用不上，并保持使用中
    await page.click('#es-held [data-held="use"]');
    await page.waitForTimeout(80);
    await gotoNear(page, 'o_r1_painting');
    await page.click('.es-label[data-id="o_r1_painting"]');
    await page.waitForTimeout(200);
    check(!(await page.evaluate(function () { return window.ESUI.anyModalOpen(); })), '使用中点击线索不应打开线索弹窗');
    const wrongToast = await page.evaluate(function () {
      var list = document.querySelectorAll('#es-toast .es-toast-msg');
      return list.length ? list[list.length - 1].textContent : '';
    });
    check(wrongToast.indexOf('好像用不上') >= 0, '使用中点到不匹配对象应提示好像用不上，实际：' + wrongToast);
    check(await page.evaluate(function () { return window.ESUI.isUsingItem(); }), '使用失败后应保持使用中');
    // 使用中点击红烛：触发点燃，成功后自动退出使用并取消选中
    await gotoNear(page, 'o_r1_candle');
    await page.click('.es-label[data-id="o_r1_candle"]');
    await page.waitForSelector('#es-cutscene:not([hidden])', { timeout: 4000 });
    await shot(page, '03-r1-cutscene.png');
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p1_1 && st.flags.r1_candle_lit, '点燃红烛后 p1_1 与 r1_candle_lit 应成立');
    check(await page.evaluate(function () { return window.ESUI.getSelectedItem() === null && !window.ESUI.isUsingItem(); }), '使用成功后应退出使用并取消选中');
    check(st.inventory.indexOf('yanghuo') >= 0, '洋火未消耗仍在背包');
    // 中堂画显字
    await interact(page, 'o_r1_painting');
    await page.waitForTimeout(180);
    const clueText = await page.evaluate(function () {
      var el = document.querySelector('#es-modal-root .es-modal-text');
      return el ? el.textContent : '';
    });
    check(clueText.indexOf('四席空待') >= 0, '点烛后中堂画应显字，实际：' + clueText);
    await closeModalIfAny(page);
    // 清空手持，避免影响后续
    await page.evaluate(function () { window.ESApp.setSelectedItem(null); });

    section('4. R1：礼箱密码 1023（先输错再输对）');
    await gotoNear(page, 'o_r1_box');
    await page.click('.es-label[data-id="o_r1_box"]');
    await page.waitForSelector('.es-keypad', { timeout: 3000 });
    await typeCode(page, '1111');
    st = await stateOf(page);
    check(st.stats.wrongCodes === 1, '输错一次 wrongCodes 应为 1，实际：' + st.stats.wrongCodes);
    check(!st.solved.p1_2, '输错不应解开礼箱');
    await typeCode(page, '1023');
    await page.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 3000 });
    const gainBox = await gainItems(page);
    check(gainBox.indexOf('tongyaoshi') >= 0 && gainBox.indexOf('hunyue_shang') >= 0, '礼箱获得道具应一次弹窗展示铜钥匙与婚书残页·上，实际：' + JSON.stringify(gainBox));
    st = await stateOf(page);
    check(st.solved.p1_2 && st.flags.r1_box_open, '密码 1023 应解开礼箱');
    check(st.inventory.indexOf('tongyaoshi') >= 0 && st.inventory.indexOf('hunyue_shang') >= 0, '礼箱应给出铜钥匙与婚书残页·上');
    check(!(await page.evaluate(function () { return !!document.querySelector('.es-keypad'); })), '解谜后谜题弹窗应关闭');
    await acceptGains(page);
    check(!(await page.evaluate(function () { return window.ESUI.anyModalOpen(); })), '收下后获得道具弹窗应关闭');

    section('5. R1：铜钥匙开东厢门 → 出口前往 R2');
    check(await selectItem(page, 'tongyaoshi'), '应能选中铜钥匙');
    await gotoNear(page, 'o_r1_door');
    await page.click('.es-label[data-id="o_r1_door"]');
    await page.waitForTimeout(220);
    st = await stateOf(page);
    check(st.flags.r1_door_open && st.inventory.indexOf('tongyaoshi') < 0, '铜钥匙应开门并被消耗');
    check(await page.evaluate(function () { return window.ESUI.getSelectedItem() === null; }), '钥匙消耗后应清空手持');
    // 未到门口时出口按钮不应出现
    await page.evaluate(function () { window.ESApp.teleport(-3.0, 2.0); window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(180);
    check((await page.$('#es-exit:not([hidden])')) === null, '远离门时不应显示出口按钮');
    const exitInfo = await enterExit(page);
    check(exitInfo && exitInfo.unlocked, '门口应出现可用出口');
    await shot(page, '04-r1-exit.png');
    await clickExit(page);
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r2', '通过出口后应在 r2，实际：' + st.room);
    check(await page.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r2', '引擎应加载 r2 场景');

    section('5b. 返回上一间：R2 南侧门口返回 R1，再进 R2');
    await page.evaluate(function () { window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(180);
    check((await page.$('#es-exit:not([hidden])')) === null, 'R2 出生点不应落在返回区里');
    await page.evaluate(function () { window.ESApp.teleport(0, 4.25); window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(220);
    const backBtn = await page.$('[data-exit="go"]');
    const backTxt = backBtn ? (await backBtn.textContent()).trim() : '';
    check(backTxt === '返回喜堂前厅', 'R2 南侧门口应出现返回按钮，实际：' + backTxt);
    if (backBtn) await backBtn.click();
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r1' && (await page.evaluate(function () { return window.ESEngine.getSceneKey(); })) === 'r1', '点击返回后应回到 r1，实际：' + st.room);
    check(await clickExit(page), '回到 r1 后应能再次前往东厢');
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r2', '再次通过东厢门应回到 r2，实际：' + st.room);

    section('6. R2 东厢：四季绣屏 → 妆奁 0707 → 银剪刀剪红线 → 前往 R3');
    check(await interact(page, 'o_r2_note'), '应能查看绷架字条');
    await page.waitForTimeout(150);
    await closeModalIfAny(page);
    await gotoNear(page, 'o_r2_screens');
    await page.click('.es-label[data-id="o_r2_screens"]');
    await page.waitForSelector('.es-seq-opts', { timeout: 3000 });
    // 先点错一次：夏 → 应清空序列且不解开
    await page.click('.es-seq-opt[data-opt="xia"]');
    await page.waitForTimeout(150);
    check(!(await stateOf(page)).solved.p2_1, '四季顺序点错不应解开');
    await clickOpts(page, ['chun', 'xia', 'qiu', 'dong']);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p2_1 && st.flags.r2_screens_done && st.inventory.indexOf('yinjiandao') >= 0, '四季绣屏应解开并给出银剪刀');
    // 妆奁 0707
    await gotoNear(page, 'o_r2_box');
    await page.click('.es-label[data-id="o_r2_box"]');
    await typeCode(page, '0707');
    await page.waitForSelector('#es-modal-root [data-gain-ok="1"]', { timeout: 3000 });
    const gainDresser = await gainItems(page);
    check(gainDresser.indexOf('yinzai') >= 0 && gainDresser.indexOf('hunyue_xia') >= 0 && gainDresser.indexOf('jueshu') >= 0, '妆奁获得道具应一次展示 3 件，实际：' + JSON.stringify(gainDresser));
    await acceptGains(page);
    st = await stateOf(page);
    check(st.solved.p2_2 && st.inventory.indexOf('yinzai') >= 0 && st.inventory.indexOf('hunyue_xia') >= 0 && st.inventory.indexOf('jueshu') >= 0, '妆奁 0707 应给出银簪/婚书残页·下/绝笔信');
    // 银剪刀剪红线
    check(await selectItem(page, 'yinjiandao'), '应能选中银剪刀');
    await gotoNear(page, 'o_r2_chest');
    await page.click('.es-label[data-id="o_r2_chest"]');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p2_3 && st.flags.r2_door_open && st.inventory.indexOf('xiuxie') >= 0, '剪红线后应开门并获得绣鞋');
    await page.evaluate(function () { window.ESApp.setSelectedItem(null); });
    check(await clickExit(page), '应能点击前往西厢工坊');
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r3', '应进入 r3，实际：' + st.room);

    section('7. R3 西厢工坊：工序料箱 → 朱砂笔点睛 → 单人夹道撬匣 → 前往 R4');
    check(await interact(page, 'o_r3_manual'), '应能查看扎纸谱');
    await page.waitForTimeout(150);
    await closeModalIfAny(page);
    await gotoNear(page, 'o_r3_bench');
    await page.click('.es-label[data-id="o_r3_bench"]');
    await clickOpts(page, ['xuanzhi', 'zhagu', 'huzhi', 'caihui', 'dianjing']);
    await acceptGains(page);
    st = await stateOf(page);
    check(st.solved.p3_1 && st.inventory.indexOf('zhusha') >= 0 && st.inventory.indexOf('shouji1') >= 0, '工序料箱应解开并给出朱砂笔与手记一');
    check(await selectItem(page, 'zhusha'), '应能选中朱砂笔');
    await gotoNear(page, 'o_r3_guard');
    await page.click('.es-label[data-id="o_r3_guard"]');
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p3_2 && st.flags.r3_guard_moved, '点睛后纸人应让开');
    await page.evaluate(function () { window.ESApp.setSelectedItem(null); });
    // 纸人让开后夹道入口出现
    await page.waitForFunction(function () { return !!document.querySelector('.es-label[data-id="o_r3_passage"]'); }, null, { timeout: 3000 }).catch(function () {});
    check(await interact(page, 'o_r3_passage'), '应能进入纸扎夹道');
    await page.waitForTimeout(600);
    st = await stateOf(page);
    check(st.solo && st.solo.scene === 'r3_passage' && st.solo.by === 'local', '应处于单人夹道场景');
    check(await page.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r3_passage', '引擎应加载 r3_passage');
    check(await page.evaluate(function () { var b = document.getElementById('es-solo-banner'); return b && !b.hidden; }), '夹道内应显示单人横幅');
    await shot(page, '05-r3-passage.png');
    // 银簪撬匣
    check(await selectItem(page, 'yinzai'), '应能选中银簪');
    await gotoNear(page, 'o_r3p_box');
    await page.click('.es-label[data-id="o_r3p_box"]');
    await page.waitForTimeout(300);
    await acceptGains(page);
    st = await stateOf(page);
    check(st.solved.p3_3 && st.flags.r3_passage_done && st.inventory.indexOf('changmingsuo') >= 0 && st.inventory.indexOf('shouji2') >= 0, '撬开竹篾匣应得长命锁与手记二');
    await page.evaluate(function () { window.ESApp.setSelectedItem(null); });
    check(await clickExit(page), '夹道出口应能离开');
    await page.waitForTimeout(600);
    st = await stateOf(page);
    check(!st.solo && st.room === 'r3', '离开夹道后应回到 r3 且 solo 为空');
    check(await page.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 'r3', '引擎应回到 r3 场景');
    check(await clickExit(page), '应能前往祠堂');
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r4', '应进入 r4，实际：' + st.room);

    section('8. R4 祠堂：牌位归位 → 七盏长明灯 → 暗门前往 R5');
    check(await interact(page, 'o_r4_ledger'), '应能查看族谱单页');
    await page.waitForTimeout(150);
    await closeModalIfAny(page);
    await gotoNear(page, 'o_r4_tablets');
    await page.click('.es-label[data-id="o_r4_tablets"]');
    await placeMap(page, [['s1', 't1'], ['s2', 't2'], ['s3', 't3'], ['s4', 't4'], ['s5', 't5']]);
    await acceptGains(page);
    st = await stateOf(page);
    check(st.solved.p4_1 && st.inventory.indexOf('huozhezi') >= 0, '牌位归位应解开并给出火折子');
    await gotoNear(page, 'o_r4_lamps');
    await page.click('.es-label[data-id="o_r4_lamps"]');
    await lightsPress(page, [1, 4]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p4_2 && st.flags.r4_lamps_done && st.inventory.indexOf('hunyue') >= 0 && st.inventory.indexOf('timingfu') >= 0, '七盏灯应解开并给出完整婚书与替命符');
    check(await clickExit(page), '应能推开暗门');
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r5', '应进入 r5，实际：' + st.room);
    // 洞房可返回祠堂补漏，再从暗门回到洞房（状态保留）
    await page.evaluate(function () { window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(180);
    check((await page.$('#es-exit:not([hidden])')) === null, 'R5 出生点不应落在返回区里');
    await page.evaluate(function () { window.ESApp.teleport(0, 5.45); window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(220);
    const r5Back = await page.$('[data-exit="go"]');
    const r5BackTxt = r5Back ? (await r5Back.textContent()).trim() : '';
    check(r5BackTxt === '返回祠堂', 'R5 南侧门洞应出现返回按钮，实际：' + r5BackTxt);
    if (r5Back) await r5Back.click();
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r4' && (await page.evaluate(function () { return window.ESEngine.getSceneKey(); })) === 'r4', '从洞房返回后应在 r4，实际：' + st.room);
    check(st.solved.p4_1 && st.solved.p4_2, '返回祠堂后谜题状态应保留');
    check(await clickExit(page), '应能从祠堂再次推开暗门');
    await page.waitForTimeout(700);
    st = await stateOf(page);
    check(st.room === 'r5', '再次进入洞房应在 r5，实际：' + st.room);
    check(st.inventory.indexOf('huozhezi') >= 0, '往返后火折子应仍在背包');
    await page.evaluate(function () { window.ESApp.teleport(0, 4.2); window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(300);
    await shot(page, '06-r5-start.png');

    section('9. R5 喜堂：四角纸替 → 朱砂涂名 → 火折子焚书 → 结局演出与结算');
    // 未解四角前婚书不可见，火盆提示需要涂名
    await gotoNear(page, 'o_r5_corners');
    await page.click('.es-label[data-id="o_r5_corners"]');
    await placeMap(page, [['paper_man', 'xitie'], ['paper_horse', 'xiuxie'], ['paper_sedan', 'timingfu'], ['paper_girl', 'changmingsuo']]);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p5_1 && st.flags.r5_corners_done, '四角纸替应归位');
    check(await selectItem(page, 'zhusha'), '应能选中朱砂笔');
    await gotoNear(page, 'o_r5_weddingbook');
    await page.click('.es-label[data-id="o_r5_weddingbook"]');
    await skipCutscene(page);
    st = await stateOf(page);
    check(st.solved.p5_2 && st.flags.r5_name_erased, '朱砂应涂去婚书名字');
    await page.evaluate(function () { window.ESApp.setSelectedItem(null); });
    check(await selectItem(page, 'huozhezi'), '应能选中火折子');
    await gotoNear(page, 'o_r5_brazier');
    await page.click('.es-label[data-id="o_r5_brazier"]');
    await page.waitForSelector('#es-cutscene:not([hidden])', { timeout: 4000 });
    await shot(page, '07-ending-cutscene.png');
    await skipCutscene(page);
    await page.waitForSelector('.es-ending', { timeout: 4000 });
    st = await stateOf(page);
    check(st.phase === 'ended' && st.result && st.result.grade, '结局后 phase=ended 且应有评级');
    await shot(page, '08-ending-modal.png');
    await noOverflow(page, '结算弹窗');
    const hasSave = await page.evaluate(function () { return !!localStorage.getItem('escape-room-save-v1:paper-bride'); });
    check(!hasSave, '通关后应清除本地存档');

    section('10. 再入一次 & 存档/继续');
    await page.click('[data-end="again"]');
    await page.waitForSelector('#es-hud:not([hidden])', { timeout: 5000 });
    await page.waitForTimeout(500);
    st = await stateOf(page);
    check(st && st.room === 'r1' && st.phase === 'playing' && !st.solved.p1_1, '再入一次应重置到 r1');
    // 保存点：拾取洋火后刷新页面应出现“继续探索”
    check(await interact(page, 'o_r1_matches'), '新局应能再次拾取洋火');
    await page.waitForTimeout(120);
    await acceptGains(page);
    await page.waitForTimeout(180);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.es-landing', { timeout: 8000 });
    const contExists = await page.$('[data-act="continue"]');
    check(contExists !== null, '有存档时落地页应显示继续探索');
    if (contExists) await contExists.click();
    await page.waitForSelector('#es-hud:not([hidden])', { timeout: 6000 });
    await page.waitForTimeout(500);
    st = await stateOf(page);
    check(st && st.room === 'r1' && st.inventory.indexOf('yanghuo') >= 0 && st.taken.o_r1_matches, '继续探索应恢复背包与拾取状态');
    await noOverflow(page, '继续探索后 HUD');

    check(await page.evaluate(function () { return window.ESEngine.getPlayerStyle && window.ESEngine.getPlayerStyle() === 'paper'; }), '第一章应保持纸人风格玩家形象');
    section('11. 提示系统与移动');
    // 打开提示面板，取一级提示
    await page.click('#es-hint-btn');
    await page.waitForSelector('.es-hint-list', { timeout: 3000 });
    const hintRows = await page.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('[data-hint-row]'), function (el) { return el.getAttribute('data-hint-row'); });
    });
    check(hintRows.indexOf('p1_1') >= 0 && hintRows.indexOf('p1_2') >= 0, '提示面板应列出当前房间已到达的机关');
    check(hintRows.indexOf('p2_1') < 0 && hintRows.indexOf('p5_1') < 0, '提示面板不应列出尚未到达的机关');
    check(!(await page.$('[data-hint-get="p2_1"]')), '尚未到达的机关不应显示再提示按钮');
    const beforeHints = (await stateOf(page)).stats.hints;
    await page.evaluate(function () { window.__hintBackdrop = document.querySelector('.es-backdrop'); });
    await page.click('[data-hint-get="p1_1"]');
    await page.waitForTimeout(250);
    st = await stateOf(page);
    check((st.stats.hints.p1_1 || 0) === (beforeHints.p1_1 || 0) + 1, '点击提示应增加提示等级');
    check(await page.evaluate(function () { return document.querySelector('.es-backdrop') === window.__hintBackdrop; }), '点击再提示时提示弹窗应原地刷新，不重建遮罩避免闪烁');
    const hintLines = await page.evaluate(function () { return document.querySelectorAll('.es-hint-line:not(.dim)').length; });
    check(hintLines >= 1, '提示面板应显示已解锁的提示文本');
    await shot(page, '09-hint-panel.png');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check(!(await page.evaluate(function () { return window.ESUI.anyModalOpen(); })), 'Esc 应关闭提示面板');

    // 选中道具后移动应自动放下
    check(await pickItem(page, 'yanghuo'), '移动前应能选中洋火');
    // 模拟持续按键移动（键盘），验证位置变化与自动放下
    const p0 = await page.evaluate(function () { return window.ESEngine.getPlayerPos(); });
    await page.keyboard.down('a');
    await page.waitForTimeout(500);
    await page.keyboard.up('a');
    await page.waitForTimeout(120);
    const p1 = await page.evaluate(function () { return window.ESEngine.getPlayerPos(); });
    check(Math.abs(p1.x - p0.x) > 0.1, '键盘移动应改变玩家位置（dx=' + (p1.x - p0.x).toFixed(2) + '）');
    check(await page.evaluate(function () { return window.ESUI.getSelectedItem() === null && !window.ESUI.isUsingItem(); }), '移动后应自动放下道具');

    section('12. 运行期问题检查');
    check(problems.length === 0, '不应有 pageerror / console.error / HTTP≥400 / 请求失败：\n    ' + problems.join('\n    '));
  } catch (e) {
    failures.push('异常：' + (e && e.stack || e));
    console.log('  ✗ 异常：' + (e && e.stack || e));
    try { await shot(page, '99-failure.png'); } catch (err) {}
  } finally {
    await browser.close();
    server.close();
  }

  console.log('\n———— 结果 ————');
  console.log('通过 ' + (checks - failures.length) + ' / ' + checks + ' 项检查');
  if (failures.length) {
    console.log('失败 ' + failures.length + ' 项：');
    failures.forEach(function (f) { console.log('  - ' + f); });
    process.exit(1);
  } else {
    console.log('全部通过 ✓');
  }
}

run().catch(function (e) { console.error(e); process.exit(1); });
