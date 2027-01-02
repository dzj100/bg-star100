#!/usr/bin/env node
'use strict';

/**
 * 密室逃脱 · 夜戏台 单人 E2E
 * 自带静态服务器，用 Playwright（移动视口）走完整章节：
 * 落地页（封面/BGM）→ T1 售票前厅 → T2 后台 → T3 妆房 → T4 衣箱库/吊杆地窖
 * → T5 乐池琴房 → T6 祖师堂/屋顶跑马廊 → T7 戏台终幕 → 结算 → 再入夜戏台。
 * 用法：node escape-room/test-e2e-nt.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const CH = 'night-theatre';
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
  '.json': 'application/json',
  '.mp3': 'audio/mpeg'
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

async function modalText(page) {
  return await page.evaluate(function () {
    var r = document.getElementById('es-modal-root');
    return r ? r.innerText : '';
  });
}

async function gotoNear(page, id) {
  const stand = await page.evaluate(function (objId) {
    var eng = window.ESEngine;
    var a = eng.getAnchorOf(objId);
    if (!a) return null;
    var state = window.ESApp.getState();
    var scene = window.ESState.viewerScene(state, 'local');
    var obj = window.ESState.findObject(ES_CHAPTERS['night-theatre'], scene, objId);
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
    var room = ES_CHAPTERS['night-theatre'].rooms[scene];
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
          if (dO <= o.r && dO < dTarget) { shadowed = true; break; }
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
  if (!el) {
    const dbg = await page.evaluate(function (objId) {
      var eng = window.ESEngine;
      return {
        pos: eng.getPlayerPos(),
        anchor: eng.getAnchorOf(objId),
        scene: eng.getSceneKey(),
        labels: Array.prototype.map.call(document.querySelectorAll('.es-label'), function (n) {
          return n.getAttribute('data-id') + ':' + n.className;
        }),
        modalOpen: window.ESUI && window.ESUI.anyModalOpen ? window.ESUI.anyModalOpen() : null
      };
    }, id);
    console.log('  [interact fail]', id, JSON.stringify(dbg));
    return false;
  }
  await el.click();
  await page.waitForTimeout(140);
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

async function clickExit(page, zone) {
  if (zone) {
    await page.evaluate(function (z) {
      window.ESApp.teleport(z.x, z.z);
      window.ESApp.updateExitPrompt();
    }, zone);
    await page.waitForTimeout(180);
  }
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
  await page.waitForTimeout(420);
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
    const sel = '.es-lamp[data-lamp="' + i + '"]';
    await page.waitForSelector(sel, { timeout: 2500 });
    await page.click(sel);
    await page.waitForTimeout(110);
  }
  await page.waitForTimeout(240);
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

async function exitInfo(page, x, z) {
  return await page.evaluate(function (pos) {
    window.ESApp.teleport(pos.x, pos.z);
    window.ESApp.updateExitPrompt();
    var cur = window.ESApp.currentExit();
    return cur ? { label: cur.label, unlocked: cur.unlocked, to: cur.to, inZone: cur.inZone, soloReturn: !!cur.ex.soloReturn } : null;
  }, { x: x, z: z });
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
    section('1. 启动与落地页（封面 / 入口）');
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.es-landing', { timeout: 8000 });
    await page.waitForTimeout(600);
    const titleText = await page.textContent('.es-landing-title');
    check(titleText && titleText.indexOf('夜戏台') >= 0, '落地页标题应为夜戏台，实际：' + titleText);
    check((await page.textContent('.es-landing-kicker')).indexOf('梨园') >= 0, 'kicker 应显示主题副题（梨园怪谈）');
    const newBtnText = await page.textContent('[data-act="new"]');
    check(newBtnText && newBtnText.indexOf('夜探') >= 0, '单人按钮应显示“夜探人和台”，实际：' + newBtnText);
    const cover = await page.evaluate(function () {
      var img = document.querySelector('.es-landing-img');
      return img ? { src: img.getAttribute('src'), complete: img.complete, w: img.naturalWidth, h: img.naturalHeight } : null;
    });
    check(cover && cover.src.indexOf('cover-night-theatre.jpg') >= 0 && cover.complete && cover.w > 0, '落地页封面图应加载成功：' + JSON.stringify(cover));
    await noOverflow(page, '落地页');
    await shot(page, 'e2e-nt-01-landing.png');

    section('2. 新游戏进入 T1 售票前厅（BGM / 移动 / 触控）');
    const newVisible = await page.isVisible('[data-act="new"]');
    if (!newVisible) await page.addStyleTag({ content: '.es-landing-actions{display:flex !important;}' });
    await page.click('[data-act="new"]');
    await page.waitForSelector('#es-hud:not([hidden])', { timeout: 6000 });
    await page.waitForFunction(function () { return window.ESApp && window.ESApp.isPlaying(); }, null, { timeout: 4000 });
    await page.waitForTimeout(700);
    let st = await stateOf(page);
    check(st && st.room === 't1', '起始房间应为 t1，实际：' + (st && st.room));
    check(st && st.inventory.indexOf('huochai') < 0, '初始背包不应有火柴');
    check(await page.evaluate(function () { return window.ESEngine.getSceneKey(); }) === 't1', '引擎应加载 t1 场景');
    check(await page.evaluate(function () { return window.ESEngine.getPlayerStyle && window.ESEngine.getPlayerStyle() === 'theatre'; }), '第三章应使用民国戏班风格玩家形象');
    check((await page.textContent('#es-room-name')).indexOf('售票前厅') >= 0, '房间名应为售票前厅');
    const bgm = await page.evaluate(function () { return window.ESAudio && window.ESAudio.getBgmInfo ? window.ESAudio.getBgmInfo() : null; });
    check(bgm && bgm.url.indexOf('audio/bgm-night-theatre.mp3') >= 0 && bgm.loop && bgm.wanted, '章节 BGM 应加载并循环：' + JSON.stringify(bgm));
    check(await page.isVisible('#es-joy'), '移动端应显示虚拟摇杆');
    await noOverflow(page, '游戏内 HUD');
    const p0 = await page.evaluate(function () { return window.ESEngine.getPlayerPos(); });
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(420);
    await page.keyboard.up('ArrowUp');
    await page.waitForTimeout(120);
    const p1 = await page.evaluate(function () { return window.ESEngine.getPlayerPos(); });
    check(Math.abs(p1.z - p0.z) + Math.abs(p1.x - p0.x) > 0.2, '售票前厅出生点应能正常移动（dz=' + (p1.z - p0.z).toFixed(2) + '）');

    section('3. T1：火柴点灯 → 戏箱 0907 → 钥匙开后台门');
    check(await interact(page, 'o_t1_matches'), '应能拾取火柴');
    check((await gainItems(page)).join(',').indexOf('huochai') >= 0, '拾取弹窗应展示火柴');
    await acceptGains(page);
    check(await selectItem(page, 'huochai'), '应能选中火柴');
    check(await interact(page, 'o_t1_lamp'), '应对吊灯使用火柴');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t1_lamp_on, 't1_lamp_on 应置位');
    check(await interact(page, 'o_t1_box'), '可查看戏箱');
    await typeCode(page, '0907');
    check((await gainItems(page)).join(',').indexOf('yaoshi') >= 0, '戏箱弹窗应展示钥匙');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.flags.t1_box_open && st.inventory.indexOf('yaoshi') >= 0, '戏箱应给出钥匙');
    await shot(page, 'e2e-nt-02-t1-lit.png');
    check(await selectItem(page, 'yaoshi'), '应能选中钥匙');
    check(await interact(page, 'o_t1_backdoor'), '应对后台门使用钥匙');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.flags.t1_door_open && st.inventory.indexOf('yaoshi') < 0, '后台门应解锁且钥匙被消耗');
    check(await clickExit(page), '应能推开后台门');
    st = await stateOf(page);
    check(st && st.room === 't2', '应进入 t2，实际：' + (st && st.room));

    section('4. T2：把场水牌 → 检场四宝 → 纸扎检场');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't2'; }, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    check((await page.textContent('#es-room-name')).indexOf('后台') >= 0, '房间名应为后台');
    check(await interact(page, 'o_t2_board'), '可查看把场水牌');
    await seqClick(page, ['kaihun', 'huayou', 'diyu', 'jiumu']);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t2_board_done && st.inventory.indexOf('youcai') >= 0, '水牌解应置位并给出朱红油彩');
    await interact(page, 'o_t2_tools');
    await placeMap(page, [['zhenchang', 'xingmu'], ['yinfeng', 'zheshan'], ['runsang', 'chahu'], ['bixie', 'duanjian']]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t2_backstage_done && st.inventory.indexOf('jian1') >= 0, '检场四宝应置位并给出铜钥匙');
    const t2Back = await exitInfo(page, 0, 4.8);
    check(t2Back && t2Back.to === 't1' && t2Back.inZone, 't2 返回前厅区域应触发返回出口：' + JSON.stringify(t2Back));
    await shot(page, 'e2e-nt-03-t2.png');
    const t2Exit = await exitInfo(page, 4.6, -3.8);
    check(t2Exit && t2Exit.to === 't3' && t2Exit.unlocked, 't2 妆房出口应解锁：' + JSON.stringify(t2Exit));
    check(await clickExit(page, { x: 4.6, z: -3.8 }), '应能推开妆房门');
    st = await stateOf(page);
    check(st && st.room === 't3', '应进入 t3，实际：' + (st && st.room));

    section('5. T3 妆房：镜前灯 → 妆奁 0004');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't3'; }, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    check((await page.textContent('#es-room-name')).indexOf('妆房') >= 0, '房间名应为妆房');
    check(await interact(page, 'o_t3_lamps'), '可查看镜前灯');
    await lightsPress(page, [0, 1, 2]);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t3_mirror_lit, 't3_mirror_lit 应置位');
    await interact(page, 'o_t3_vanity');
    await typeCode(page, '0004');
    check((await gainItems(page)).join(',').indexOf('toumian') >= 0, '妆奁弹窗应展示点翠头面');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.flags.t3_dresser_done && st.inventory.indexOf('toumian') >= 0, '妆奁应置位并给出点翠头面');
    await shot(page, 'e2e-nt-04-t3.png');
    check(await clickExit(page, { x: 4.4, z: -3.6 }), '应能进入衣箱库');
    st = await stateOf(page);
    check(st && st.room === 't4', '应进入 t4，实际：' + (st && st.room));

    section('6. T4 衣箱库与吊杆地窖（单线）');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't4'; }, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    check((await page.textContent('#es-room-name')).indexOf('衣箱库') >= 0, '房间名应为衣箱库');
    const hatchHidden = await page.evaluate(function () {
      var el = document.querySelector('.es-label[data-id="o_t4_cellar"]');
      return !el || !el.classList.contains('is-visible');
    });
    check(hatchHidden, '配重未解时地窖入口不应可见');
    check(await interact(page, 'o_t4_chests'), '可查看四只衣箱');
    await seqClick(page, ['big', 'second', 'third', 'helmet']);
    check((await gainItems(page)).join(',').indexOf('xiyi') >= 0, '开箱弹窗应展示百蝶戏衣');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t4_wardrobe_open && st.inventory.indexOf('xiyi') >= 0, '开箱应置位并给出百蝶戏衣');
    check(await interact(page, 'o_t4_rigging'), '可查看吊杆配重');
    await lightsPress(page, [0, 1, 2, 3]);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t4_rigging_done, 't4_rigging_done 应置位');
    check(await gotoNear(page, 'o_t4_cellar'), '配重解开后地窖入口应可达');
    check(await interact(page, 'o_t4_cellar'), '可进入吊杆地窖');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't4_cellar'; }, null, { timeout: 5000 });
    await page.waitForTimeout(600);
    st = await stateOf(page);
    check(st && st.solo && st.solo.scene === 't4_cellar', '应进入单线场景 t4_cellar，实际：' + JSON.stringify(st && st.solo));
    check((await page.textContent('#es-room-name')).indexOf('地窖') >= 0, '房间名应为地窖');
    check(await selectItem(page, 'huochai'), '应能选中火柴（用于地窖马灯）');
    check(await interact(page, 'o_t4sp_lamp'), '应对地窖马灯使用火柴');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.flags.t4_cellar_done && st.inventory.indexOf('xiben') >= 0, '地窖马灯应置位并给出手抄戏本');
    await shot(page, 'e2e-nt-05-t4-cellar.png');
    const soloExit4 = await exitInfo(page, 0, 3.2);
    check(soloExit4 && soloExit4.soloReturn && soloExit4.inZone && soloExit4.unlocked, '地窖离开区域应触发 soloReturn 出口：' + JSON.stringify(soloExit4));
    check(await clickExit(page, { x: 0, z: 3.2 }), '应能离开地窖返回衣箱库');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't4'; }, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    st = await stateOf(page);
    check(st && !st.solo, '离开地窖后 solo 应清空');
    const t4Exit = await exitInfo(page, 4.6, -3.8);
    check(t4Exit && t4Exit.to === 't5' && t4Exit.unlocked, 't4 乐池琴房出口应解锁：' + JSON.stringify(t4Exit));
    check(await clickExit(page, { x: 4.6, z: -3.8 }), '应能进入乐池琴房');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't5'; }, null, { timeout: 5000 });
    await page.waitForTimeout(600);
    await closeModalIfAny(page);
    st = await stateOf(page);
    check(st && st.room === 't5', '应进入 t5，实际：' + (st && st.room));

    section('7. T5 乐池琴房：乐器归位 → 乐池地灯 → 祖师堂门');
    check((await page.textContent('#es-room-name')).indexOf('乐池琴房') >= 0, '房间名应为乐池琴房');
    check(await interact(page, 'o_t5_rack'), '可查看乐器架');
    await placeMap(page, [['wenL', 'jinghu'], ['wenR', 'yueqin'], ['wuL', 'suona'], ['wuB', 'tanggu']]);
    check((await gainItems(page)).join(',').indexOf('luochui') >= 0, '乐器架弹窗应展示鎏金锣槌');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t5_music_done && st.inventory.indexOf('luochui') >= 0, '乐器归位应置位并给出鎏金锣槌');
    check(await interact(page, 'o_t5_bandlights'), '可查看乐池地灯');
    await lightsPress(page, [0, 1, 2]);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t5_band_done, 't5_band_done 应置位');
    await shot(page, 'e2e-nt-06-t5.png');
    const t5Exit = await exitInfo(page, 4.6, -3.8);
    check(t5Exit && t5Exit.to === 't6' && t5Exit.unlocked, 't5 祖师堂出口应解锁：' + JSON.stringify(t5Exit));
    check(await clickExit(page, { x: 4.6, z: -3.8 }), '应能进入祖师堂');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't6'; }, null, { timeout: 5000 });
    await page.waitForTimeout(600);
    await closeModalIfAny(page);
    st = await stateOf(page);
    check(st && st.room === 't6', '应进入 t6，实际：' + (st && st.room));

    section('8. T6 祖师堂与屋顶跑马廊（单线）');
    check((await page.textContent('#es-room-name')).indexOf('祖师堂') >= 0, '房间名应为祖师堂');
    check(await interact(page, 'o_t6_tablets'), '可查看祖师牌位');
    await placeMap(page, [['main', 'laolang'], ['left1', 'xishen'], ['right1', 'wuchang'], ['last', 'qishen']]);
    check((await gainItems(page)).join(',').indexOf('huoqian') >= 0, '牌位弹窗应展示铜火钳');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t6_altar_done && st.inventory.indexOf('huoqian') >= 0, '牌位归位应置位并给出铜火钳');
    check(await gotoNear(page, 'o_t6_gallery'), '牌位归位后跑马廊入口应可达');
    check(await interact(page, 'o_t6_box'), '可查看功德柜');
    await typeCode(page, '1919');
    check((await gainItems(page)).join(',').indexOf('jian2') >= 0, '功德柜弹窗应展示便笺 jian2');
    await acceptGains(page);
    st = await stateOf(page);
    check(st && st.flags.t6_case_open && st.inventory.indexOf('jian2') >= 0, '功德柜应置位并给出便笺 jian2');
    const t6Locked = await exitInfo(page, 4.8, -4.0);
    check(t6Locked && t6Locked.to === 't7' && !t6Locked.unlocked, 't6 侧幕门未拉门闩前应锁定：' + JSON.stringify(t6Locked));
    check(await interact(page, 'o_t6_gallery'), '可进入屋顶跑马廊');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't6_gallery'; }, null, { timeout: 5000 });
    await page.waitForTimeout(600);
    await closeModalIfAny(page);
    st = await stateOf(page);
    check(st && st.solo && st.solo.scene === 't6_gallery', '应进入单线场景 t6_gallery，实际：' + JSON.stringify(st && st.solo));
    check((await page.textContent('#es-room-name')).indexOf('跑马廊') >= 0, '房间名应为屋顶跑马廊');
    check(await selectItem(page, 'huoqian'), '应能选中铜火钳');
    check(await interact(page, 'o_t6sp_bar'), '应对天窗插销使用铜火钳');
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t6_gallery_done, 't6_gallery_done 应置位');
    await shot(page, 'e2e-nt-07-t6-gallery.png');
    const soloExit6 = await exitInfo(page, 0, 3.2);
    check(soloExit6 && soloExit6.soloReturn && soloExit6.inZone && soloExit6.unlocked, '跑马廊离开区域应触发 soloReturn 出口：' + JSON.stringify(soloExit6));
    check(await clickExit(page, { x: 0, z: 3.2 }), '应能离开跑马廊返回祖师堂');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't6'; }, null, { timeout: 5000 });
    await page.waitForTimeout(600);
    st = await stateOf(page);
    check(st && !st.solo, '离开跑马廊后 solo 应清空');
    const t6Exit = await exitInfo(page, 4.8, -4.0);
    check(t6Exit && t6Exit.to === 't7' && t6Exit.unlocked, 't6 推开侧幕门出口应解锁：' + JSON.stringify(t6Exit));
    check(await clickExit(page, { x: 4.8, z: -4.0 }), '应从侧幕门进入戏台');
    await page.waitForFunction(function () { return window.ESEngine.getSceneKey() === 't7'; }, null, { timeout: 5000 });
    await page.waitForTimeout(700);
    await closeModalIfAny(page);
    st = await stateOf(page);
    check(st && st.room === 't7', '应进入 t7，实际：' + (st && st.room));

    section('9. T7 戏台终幕：四角镇台 → 满台脚灯 → 重勾脸谱 → 收锣散戏');
    check((await page.textContent('#es-room-name')).indexOf('戏台') >= 0, '房间名应为戏台');
    const back7 = await exitInfo(page, 0, 5.0);
    check(back7 && back7.to === 't6' && back7.inZone && back7.unlocked !== false, 't7 返回区域应触发返回祖师堂出口：' + JSON.stringify(back7));
    const maskBefore = await page.evaluate(function () {
      var el = document.querySelector('.es-label[data-id="o_t7_mask"]');
      return !!(el && el.classList.contains('is-visible'));
    });
    check(!maskBefore, '满台灯亮前脸谱架标签不应可见');
    check(await gotoNear(page, 'o_t7_corners'), '应能到达台口四角');
    await page.waitForTimeout(300);
    await shot(page, 'e2e-nt-08-t7-stage.png');
    check(await interact(page, 'o_t7_corners'), '可打开四角镇台谜题');
    await placeMap(page, [['jiao_zq', 'chip_toumian'], ['jiao_yq', 'chip_xiyi'], ['jiao_zh', 'chip_xiben'], ['jiao_yh', 'chip_xipiao']]);
    await acceptGains(page);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t7_corners_done, 't7_corners_done 应置位');
    check(await interact(page, 'o_t7_stagelights'), '四角归位后可打开满台脚灯谜题');
    await lightsPress(page, [0, 2, 3, 4]);
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t7_lights_done, 't7_lights_done 应置位');
    check(await gotoNear(page, 'o_t7_mask'), '灯亮后可到达脸谱架');
    check(await selectItem(page, 'youcai'), '应能选中朱红油彩');
    check(await interact(page, 'o_t7_mask'), '应对脸谱架使用朱红油彩');
    await skipCutscene(page);
    st = await stateOf(page);
    check(st && st.flags.t7_mask_done, 't7_mask_done 应置位');
    check(await gotoNear(page, 'o_t7_gong'), '应能到达大锣');
    check(await selectItem(page, 'luochui'), '应能选中鎏金锣槌');
    check(await interact(page, 'o_t7_gong'), '应对大锣使用鎏金锣槌');
    await page.waitForSelector('#es-cutscene:not([hidden])', { timeout: 4000 }).catch(function () {});
    await page.waitForTimeout(600);
    await shot(page, 'e2e-nt-09-ending-cutscene.png');
    const endInfo = await page.evaluate(function () {
      var s = window.ESApp.getState();
      var ch = ES_CHAPTERS['night-theatre'];
      var cs = document.getElementById('es-cutscene');
      var r = s.result;
      return {
        phase: s.phase,
        flag: !!(s.flags && s.flags.t7_curtain_call),
        endedAt: s.stats && s.stats.endedAt ? s.stats.endedAt : 0,
        result: r ? JSON.parse(JSON.stringify(r)) : null,
        recomputed: r ? window.ESState.computeScore(s, ch) : null,
        cutsceneStyle: cs ? cs.className : '',
        cutsceneOpen: !!(cs && !cs.hidden)
      };
    });
    check(endInfo.phase === 'ended', '收锣后 state.phase 应为 ended，实际：' + endInfo.phase);
    check(endInfo.flag && endInfo.endedAt > 0, '收锣应置位 t7_curtain_call 并记录 endedAt');
    check(endInfo.result && endInfo.recomputed && endInfo.result.score === endInfo.recomputed.score
      && endInfo.result.grade === endInfo.recomputed.grade, 'state.result 应与 computeScore 一致：' + JSON.stringify(endInfo.result));
    check(endInfo.cutsceneOpen && endInfo.cutsceneStyle.indexOf('style-ending') >= 0, '应播放 style-ending 结局过场：' + endInfo.cutsceneStyle);
    check(endInfo.result && endInfo.result.base === 1000, '计分基数应为 1000');

    await skipCutscene(page);
    await page.waitForSelector('.es-ending', { timeout: 5000 }).catch(function () {});
    await page.waitForTimeout(350);
    const board = await page.evaluate(function () {
      var el = document.querySelector('.es-ending');
      if (!el) return null;
      return {
        text: el.innerText,
        grade: (el.querySelector('.es-ending-grade') || {}).textContent || '',
        score: (el.querySelector('.es-ending-score') || {}).textContent || '',
        again: (el.querySelector('[data-end="again"]') || {}).textContent || '',
        home: (el.querySelector('[data-end="home"]') || {}).textContent || ''
      };
    });
    check(!!board, '结局过场后应弹出结算面板 .es-ending');
    if (board) {
      const res = endInfo.result || {};
      check(board.text.indexOf('谢幕') >= 0, '结算面板标题应含“谢幕”');
      check(board.grade.trim() === res.grade, '结算面板评级应与结果一致：' + board.grade + ' vs ' + res.grade);
      check(board.score.indexOf(String(res.score) + ' 分') >= 0, '结算面板分数应与结果一致：' + board.score);
      check(board.text.indexOf('用时') >= 0 && board.text.indexOf('提示次数') >= 0
        && board.text.indexOf('数字锁输错') >= 0 && board.text.indexOf('扣分明细') >= 0, '结算面板应展示用时/提示/输错/扣分明细');
      check(board.text.indexOf('沈浮生') >= 0 && board.text.indexOf('天字四号') >= 0, '结算面板应展示真相文本');
      check(board.again.indexOf('再入夜戏台') >= 0, '再来一次按钮文案应为“再入夜戏台”：' + board.again);
      check(board.home.indexOf('返回首页') >= 0, '应有“返回首页”按钮：' + board.home);
    }
    await shot(page, 'e2e-nt-10-ending-board.png');

    await closeModalIfAny(page);
    await page.evaluate(function () { window.ESApp.teleport(0, 3.55); window.ESApp.updateExitPrompt(); });
    await page.waitForTimeout(12000);
    await shot(page, 'e2e-nt-11-ending-dawn.png');
    const endedPhase = await stateOf(page);
    check(endedPhase && endedPhase.phase === 'ended', '关闭结算面板后终幕演完仍应保持 ended 状态');

    section('10. 再入夜戏台（重新开局）');
    await page.evaluate(function () {
      var btn = document.querySelector('[data-end="again"]');
      if (btn) btn.click();
      else if (window.ESApp && window.ESApp.newGame) window.ESApp.newGame();
    });
    await page.waitForTimeout(900);
    await closeModalIfAny(page);
    st = await stateOf(page);
    check(st && st.phase === 'playing' && st.room === 't1' && !st.flags.t7_curtain_call, '重新开局应回到 t1 且结束状态清空');
    check(st && st.inventory.length === 1 && st.inventory[0] === 'xipiao', '重新开局背包应只剩初始戏票：' + JSON.stringify(st && st.inventory));

    section('11. 章节目录入口（无参 index.html）');
    await page.goto('http://127.0.0.1:' + port + '/escape-room/index.html', { waitUntil: 'load' });
    await page.waitForSelector('.es-chapters-page', { timeout: 8000 });
    await page.waitForTimeout(500);
    const chapters = await page.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.es-chapter-card'), function (a) {
        var img = a.querySelector('.es-chapter-img');
        return {
          href: a.getAttribute('href'),
          title: (a.querySelector('.es-chapter-title') || {}).textContent || '',
          cover: img ? { src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 } : null
        };
      });
    });
    const ntCard = chapters.filter(function (c) { return c.href === '?chapter=night-theatre'; })[0];
    check(!!ntCard && ntCard.title.indexOf('夜戏台') >= 0, '章节目录应有《夜戏台》入口：' + JSON.stringify(chapters));
    check(!!(ntCard && ntCard.cover && ntCard.cover.ok), '章节目录《夜戏台》封面应加载成功：' + JSON.stringify(ntCard && ntCard.cover));
    await noOverflow(page, '章节目录');
    await shot(page, 'e2e-nt-12-chapters.png');

    section('12. 运行期问题检查');
    await page.waitForTimeout(300);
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
