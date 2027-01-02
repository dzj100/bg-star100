#!/usr/bin/env node
'use strict';

/**
 * 密室逃脱 · 子夜上载 单人 E2E
 * 自带静态服务器，用 Playwright（移动视口）走完整章节：
 * S1 接待中庭 → S2 记忆陈列馆 → S3 冷却机房/维修竖井 → S4 观测穹顶 → S5 核心舱 → 结算。
 * 用法：node escape-room/test-e2e-mu.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const CH = 'midnight-upload';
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

async function stateOf(page) {
  return await page.evaluate(function () {
    var s = window.ESApp && window.ESApp.getState && window.ESApp.getState();
    return s ? JSON.parse(JSON.stringify(s)) : null;
  });
}

async function gotoNear(page, id) {
  const stand = await page.evaluate(function (objId) {
    var eng = window.ESEngine;
    var a = eng.getAnchorOf(objId);
    if (!a) return null;
    var state = window.ESApp.getState();
    var scene = window.ESState.viewerScene(state, 'local');
    var obj = window.ESState.findObject(ES_CHAPTERS['midnight-upload'], scene, objId);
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
    var room = ES_CHAPTERS['midnight-upload'].rooms[scene];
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
  const sel = '.es-label[data-id="' + id + '"].is-visible';
  const el = await page.$(sel);
  if (!el) return false;
  await el.click();
  await page.waitForTimeout(120);
  return true;
}

async function selectItem(page, itemId) {
  const chip = await page.$('.es-inv .es-item[data-item="' + itemId + '"]');
  if (!chip) return false;
  await chip.click();
  await page.waitForTimeout(80);
  const held = await page.$('#es-held [data-held="use"]');
  if (!held) return false;
  await held.click();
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
  }, null, { timeout: 5000 }).catch(function () {});
  await page.waitForTimeout(120);
}

async function clickExit(page) {
  const ok = await page.evaluate(function () {
    var cur = window.ESApp.currentExit();
    if (!cur) return null;
    window.ESApp.teleport(cur.ex.zone.x, cur.ex.zone.z);
    window.ESApp.updateExitPrompt();
    return { label: cur.label, unlocked: cur.unlocked };
  });
  if (!ok) return false;
  await page.waitForTimeout(180);
  await page.waitForSelector('[data-exit="go"]', { timeout: 3000 }).catch(function () {});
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

async function seqClick(page, ids) {
  await page.waitForSelector('.es-seq-opts', { timeout: 3000 });
  for (const id of ids) {
    await page.click('.es-seq-opt[data-opt="' + id + '"]');
    await page.waitForTimeout(70);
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

async function run() {
  const server = await startServer();
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/escape-room/index.html?chapter=' + CH;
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
    await page.waitForTimeout(600);
    const titleText = await page.textContent('.es-landing-title');
    check(titleText && titleText.indexOf('子夜上载') >= 0, '落地页标题应为子夜上载，实际：' + titleText);
    check((await page.textContent('.es-landing-kicker')).indexOf('科幻悬疑') >= 0, 'kicker 应显示主题副题（科幻悬疑）');
    const newBtnText = await page.textContent('[data-act="new"]');
    check(newBtnText && newBtnText.indexOf('接入') >= 0, '单人按钮应显示“接入第 88 层”');
    await noOverflow(page, '落地页');
    await shot(page, 'mu-01-landing.png');

    section('2. 新游戏进入 S1');
    await page.click('[data-act="new"]');
    await page.waitForSelector('#es-hud:not([hidden])', { timeout: 6000 });
    await page.waitForFunction(function () { return window.ESApp && window.ESApp.isPlaying(); }, null, { timeout: 4000 });
    await page.waitForTimeout(700);
    let st = await stateOf(page);
    check(st && st.room === 's1', '起始房间应为 s1，实际：' + (st && st.room));
    check(st && st.inventory.indexOf('key1') >= 0, '初始应有人格密钥·①');
    check(await page.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 's1', '引擎应加载 s1 场景');
    const roomName = await page.textContent('#es-room-name');
    check(roomName.indexOf('接待中庭') >= 0, '房间名应显示接待中庭');
    await shot(page, 'mu-02-s1-start.png');

    section('3. S1：恢复供电 → 储物柜 2089 → 刷卡进电梯');
    check(await interact(page, 'o_s1_poster'), '应能查看导览壁报');
    await closeModalIfAny(page);
    await interact(page, 'o_s1_powerbox');
    await seqClick(page, ['main', 'backup', 'stabil', 'loop']);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.s1_power_on, '恢复供电 flag 应置位');
    await shot(page, 'mu-03-s1-power.png');
    await interact(page, 'o_s1_locker');
    await typeCode(page, '2089');
    check((await gainItems(page)).join(',').indexOf('workcard') >= 0, '储物柜获得弹窗应展示工卡');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.inventory.indexOf('workcard') >= 0 && st.inventory.indexOf('note1') >= 0, '储物柜应给出工卡与便签');
    check(await selectItem(page, 'workcard'), '应能选中工卡');
    check(await interact(page, 'o_s1_elevator'), '应能对电梯使用工卡');
    st = await stateOf(page);
    check(st && st.flags.s1_elevator_open, '电梯应解锁');
    check(await clickExit(page), '应能乘电梯下行');
    st = await stateOf(page);
    check(st && st.room === 's2', '应进入 s2，实际：' + (st && st.room));

    section('4. S2：光纤集线器 → 纪念碑展柜 0917 → 读取水晶');
    await page.waitForTimeout(500);
    await shot(page, 'mu-04-s2.png');
    await interact(page, 'o_s2_hub');
    await lightsPress(page, [2, 3, 4]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.s2_fiber_done, '导光链 flag 应置位');
    await interact(page, 'o_s2_case');
    await typeCode(page, '0917');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.inventory.indexOf('crystal') >= 0 && st.inventory.indexOf('decoder') >= 0, '展柜应给出水晶与解码器');
    check(await selectItem(page, 'decoder'), '应能选中解码器');
    check(await interact(page, 'o_s2_reader'), '应能读取水晶');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.inventory.indexOf('key2') >= 0, '读取水晶应获得人格密钥·②');
    check(st && st.flags.s2_crystal_read, '水晶读取 flag 应置位');
    check(await clickExit(page), '应能走进维护楼梯间');
    st = await stateOf(page);
    check(st && st.room === 's3', '应进入 s3，实际：' + (st && st.room));

    section('5. S3：拾取工具 → 机械臂清障 → 冷却塔 → 单人竖井');
    await page.waitForTimeout(500);
    check(await interact(page, 'o_s3_chip'), '应能拾取权限芯片');
    await acceptGains(page);
    check(await interact(page, 'o_s3_welder'), '应能拾取绝缘焊枪');
    await acceptGains(page);
    check(await selectItem(page, 'chip'), '应能选中权限芯片');
    check(await interact(page, 'o_s3_arm'), '应能授权机械臂');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.s3_arm_moved, '机械臂清障 flag 应置位');
    check(st && st.inventory.indexOf('chip') < 0, '权限芯片应被消耗');
    await interact(page, 'o_s3_console');
    await seqClick(page, ['drain', 'fill', 'press', 'cycle']);
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.inventory.indexOf('pen') >= 0 && st.inventory.indexOf('manual1') >= 0, '冷却塔暗格应给出签名笔与手记');
    // 进竖井
    check(await interact(page, 'o_s3_shaft'), '应能进入维修竖井');
    st = await stateOf(page);
    check(st && st.solo && st.solo.scene === 's3_shaft', '应处于 solo 竖井');
    await page.waitForTimeout(500);
    await shot(page, 'mu-05-shaft.png');
    check(await selectItem(page, 'welder'), '应能选中绝缘焊枪');
    check(await interact(page, 'o_s3sp_line'), '应能焊接断线');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.inventory.indexOf('key3') >= 0, '焊接断线应获得人格密钥·③');
    check(st && st.inventory.indexOf('welder') >= 0, '绝缘焊枪用后应保留');
    check(await clickExit(page), '应能离开竖井');
    st = await stateOf(page);
    check(st && !st.solo && st.room === 's3', '应回到 s3 主房间');
    check(await clickExit(page), '应能穿过气密门');
    st = await stateOf(page);
    check(st && st.room === 's4', '应进入 s4，实际：' + (st && st.room));

    section('6. S4：星图棱镜 → 哨戒灯');
    await page.waitForTimeout(500);
    await shot(page, 'mu-06-s4.png');
    await interact(page, 'o_s4_table');
    await placeMap(page, [['g1', 'pris_qing'], ['g2', 'pris_hu'], ['g3', 'pris_fei'], ['g4', 'pris_yao']]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.inventory.indexOf('datacore') >= 0, '星图解效应获得数据核');
    await interact(page, 'o_s4_sentry');
    await lightsPress(page, [0, 2]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.s4_sentry_off, '哨戒离线 flag 应置位');
    check(st && st.inventory.indexOf('key4') >= 0 && st.inventory.indexOf('badge') >= 0, '应获得授权徽记与人格密钥·④');
    check(await page.evaluate(function () { var o = window.ESState.findObject(ES_CHAPTERS['midnight-upload'], 's4', 'o_s4_eve'); return o && window.ESState.objectVisible(o, window.ESApp.getState()); }), '全息伊芙应显现');
    check(await clickExit(page), '应能乘升降井下行');
    st = await stateOf(page);
    check(st && st.room === 's5', '应进入 s5，实际：' + (st && st.room));

    check(await page.evaluate(function () { return window.ESEngine.getPlayerStyle && window.ESEngine.getPlayerStyle() === 'cyber'; }), '第二章应使用赛博风格玩家形象');
    section('7. S5：密钥归位 → 抹签 → 上载 → 结局');
    await page.waitForTimeout(500);
    await shot(page, 'mu-07-s5.png');
    const s5p0 = await page.evaluate(function () { return window.ESEngine.getPlayerPos(); });
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(450);
    await page.keyboard.up('ArrowUp');
    await page.waitForTimeout(120);
    const s5p1 = await page.evaluate(function () { return window.ESEngine.getPlayerPos(); });
    check(Math.abs(s5p1.z - s5p0.z) + Math.abs(s5p1.x - s5p0.x) > 0.2, '核心舱出生点应能正常移动（dz=' + (s5p1.z - s5p0.z).toFixed(2) + '）');
    await interact(page, 'o_s5_pods');
    await placeMap(page, [['pod_a', 'key1'], ['pod_b', 'key2'], ['pod_c', 'key3'], ['pod_d', 'key4']]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.s5_keys_done, '密钥归位 flag 应置位');
    check(await page.evaluate(function () {
      var o = window.ESState.findObject(ES_CHAPTERS['midnight-upload'], 's5', 'o_s5_screen');
      return o && window.ESState.objectVisible(o, window.ESApp.getState());
    }), '签名屏应在归位后显现');
    check(await selectItem(page, 'pen'), '应能选中权益签名笔');
    check(await interact(page, 'o_s5_screen'), '应能抹除签名');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.s5_signed_erased, '抹签 flag 应置位');
    check(await selectItem(page, 'datacore'), '应能选中数据核');
    check(await interact(page, 'o_s5_slot'), '应能上载数据核');
    await acceptGains(page);
    await page.waitForSelector('#es-cutscene:not([hidden])', { timeout: 4000 });
    await shot(page, 'mu-08-ending.png');
    await skipCutscene(page);
    await page.waitForSelector('.es-ending', { timeout: 4000 });
    const truthText = await page.textContent('.es-truth');
    check(truthText.indexOf('影子人格') >= 0, '结算应展示真相（影子人格）');
    const againText = await page.textContent('[data-end="again"]');
    check(againText && againText.indexOf('再次接入') >= 0, '结算按钮应显示“再次接入”');
    st = await stateOf(page);
    check(st && st.phase === 'ended', '章节应结束');
    check(st && st.inventory.indexOf('datacore') < 0, '数据核用后应被消耗');
    await shot(page, 'mu-09-result.png');

    section('8. 运行期问题检查');
    await page.waitForTimeout(400);
    check(problems.length === 0, '不应出现 pageerror/console.error/HTTP>=400（' + (problems.length ? problems.join(' | ') : '无') + '）');
  } finally {
    await browser.close();
    server.close();
  }

  console.log('\n———— 结果 ————');
  if (failures.length) {
    console.log('失败 ' + failures.length + ' 项：');
    failures.forEach(function (f) { console.log('  ✗ ' + f); });
    process.exit(1);
  } else {
    console.log('通过 ' + checks + ' / ' + checks + ' 项检查');
    console.log('全部通过 ✓');
  }
}

run().catch(function (e) { console.error(e); process.exit(1); });
