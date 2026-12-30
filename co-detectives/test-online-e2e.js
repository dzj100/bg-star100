#!/usr/bin/env node
'use strict';

/**
 * 合议侦探 · 联机入口 E2E
 * 用内存假房间（Node 侧共享房间表 + 页面注入 window.__CD_FAKE_NET__）模拟两位玩家，
 * 验证：创建/加入等待室 → 房主开局 → 身份门禁 → 并发采集合并 → 证据板/动态共享 →
 * 换场提议/撤销/全员确认 + 过渡动画 → 非必要网络请求抑制 → 刷新恢复 → 房主解散。
 * 用法：node co-detectives/test-online-e2e.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
require('./case-003-xiuchun-dao.js');
const CD3 = globalThis.CD_CASES['xiuchun-dao'];

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
// 步骤 6 生成零号避难所资源前，测试对缺失图片返回占位图；资源落地后自动走真实文件。
const PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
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
    server.listen(0, '127.0.0.1', function () { resolve(server); });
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
function section(name) { console.log('\n' + name); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* ---------- 内存假房间（Node 侧共享） ---------- */

function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function fakeErr(message, code) {
  const e = new Error(message);
  if (code) e.code = code;
  return e;
}

function createFakeServer() {
  const rooms = {};
  const stats = {};
  const clients = [];
  let seq = 0;
  let updateDelay = null;

  function statsFor(tag) {
    if (!stats[tag]) {
      stats[tag] = {
        createRoom: 0, joinRoom: 0, leaveRoom: 0, getRoom: 0,
        updateState: 0, subscribeRoom: 0, unsubscribe: 0,
        updates: []
      };
    }
    return stats[tag];
  }

  function broadcast(code, row) {
    clients.forEach(function (c) {
      if (!c.subs.has(code)) return;
      setTimeout(function () {
        c.page.evaluate(function (payload) {
          if (typeof window.__fakeDeliver === 'function') window.__fakeDeliver(payload.code, payload.row);
        }, { code: code, row: row == null ? null : clone(row) }).catch(function () {});
      }, 25);
    });
  }

  function registerClient(page, tag) {
    const c = { page: page, tag: tag, subs: new Set() };
    clients.push(c);
    return c;
  }

  async function dispatch(method, args, tag) {
    const st = statsFor(tag);
    if (method in st && typeof st[method] === 'number') st[method]++;

    const a = args || [];
    let latency = method === 'updateState' ? 18 : (method === 'getRoom' ? 6 : 8);
    if (method === 'updateState' && typeof updateDelay === 'function') {
      const custom = updateDelay(a, tag);
      if (custom && typeof custom.then === 'function') {
        await custom;
        latency = 0;
      } else if (typeof custom === 'number') {
        latency = custom;
      }
    }
    await sleep(latency);
    if (method === 'createRoom') {
      const hostName = a[0];
      const state = a[1];
      const status = a[2] || 'waiting';
      let code;
      do { code = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms[code]);
      const row = {
        id: 'hg-' + code,
        host_name: hostName,
        status: status,
        seats: [{ name: hostName, seatIndex: 0, joinedAt: new Date().toISOString() }],
        state: clone(state)
      };
      rooms[code] = row;
      broadcast(code, row);
      return code;
    }
    if (method === 'joinRoom') {
      const code = a[0];
      const name = a[1];
      const row = rooms[code];
      if (!row) throw fakeErr('房间不存在', 'PGRST116');
      if (row.status === 'finished') throw fakeErr('房间已经结束了');
      if (row.status === 'playing') throw fakeErr('调查进行中，暂时无法加入');
      const seats = row.seats || [];
      if (seats.length >= 4) throw fakeErr('房间已满');
      let seat = -1;
      for (let i = 0; i < 4; i++) {
        if (!seats.some(function (s) { return s.seatIndex === i; })) { seat = i; break; }
      }
      if (seat < 0) throw fakeErr('房间已满');
      seats.push({ name: name, seatIndex: seat, joinedAt: new Date().toISOString() });
      seats.sort(function (x, y) { return x.seatIndex - y.seatIndex; });
      broadcast(code, row);
      return { seatIndex: seat, room: clone(row) };
    }
    if (method === 'leaveRoom') {
      const code = a[0];
      const seat = a[1];
      const row = rooms[code];
      if (!row) return null;
      row.seats = (row.seats || []).filter(function (s) { return s && s.seatIndex !== seat; });
      if (!row.seats.length) {
        delete rooms[code];
        broadcast(code, null);
      } else {
        broadcast(code, row);
      }
      return null;
    }
    if (method === 'getRoom') {
      const code = a[0];
      const row = rooms[code];
      if (!row) throw fakeErr('房间不存在或已解散', 'PGRST116');
      return clone(row);
    }
    if (method === 'updateState') {
      const code = a[0];
      const state = a[1];
      const status = a[2];
      const expectRev = a[3];
      st.updates.push({ at: Date.now(), status: status, rev: state && state.rev });
      const row = rooms[code];
      if (!row) return { ok: false, conflict: false, error: 'room missing' };
      const curRev = row.state && typeof row.state.rev === 'number' ? row.state.rev : null;
      if (expectRev !== null && expectRev !== undefined && curRev !== expectRev) {
        return { ok: false, conflict: true };
      }
      row.state = clone(state);
      if (status) row.status = status;
      broadcast(code, row);
      return { ok: true, conflict: false };
    }
    if (method === 'subscribeRoom') {
      const code = a[0];
      const c = clients.filter(function (x) { return x.tag === tag; })[0];
      if (c && typeof code === 'string') c.subs.add(code);
      return null;
    }
    if (method === 'unsubscribe') {
      const code = a[0];
      const c = clients.filter(function (x) { return x.tag === tag; })[0];
      if (c) c.subs.delete(code);
      return null;
    }
    return null;
  }

  async function handle(method, args, tag) {
    try {
      const res = await dispatch(method, args, tag);
      return res === undefined ? null : res;
    } catch (e) {
      return { __fakeError: true, message: (e && e.message) || String(e), code: (e && e.code) || '' };
    }
  }

  return {
    rooms: rooms,
    stats: stats,
    registerClient: registerClient,
    handle: handle,
    setUpdateDelay: function (fn) { updateDelay = typeof fn === 'function' ? fn : null; }
  };
}

const FAKE_CLIENT_SOURCE = function () {
  (function () {
    const listeners = [];
    window.__fakeDeliver = function (code, row) {
      const copy = row == null ? null : JSON.parse(JSON.stringify(row));
      listeners.slice().forEach(function (l) {
        if (l.code === code && typeof l.onChange === 'function') {
          try { l.onChange(copy); } catch (e) { console.error(e); }
        }
      });
    };
    function call(method, args) {
      return window.__fakeCall(method, args).then(function (res) {
        if (res && res.__fakeError) {
          const err = new Error(res.message || 'fake error');
          if (res.code) err.code = res.code;
          throw err;
        }
        return res;
      });
    }
    const room = {
      createRoom: function (name, state, status) { return call('createRoom', [name, state, status]); },
      joinRoom: function (code, name) { return call('joinRoom', [code, name]); },
      leaveRoom: function (code, seat) { return call('leaveRoom', [code, seat]); },
      getRoom: function (code) { return call('getRoom', [code]); },
      updateState: function (code, state, status, expectRev) { return call('updateState', [code, state, status, expectRev]); },
      subscribeRoom: function (code, onChange, onStatus) {
        const entry = { code: code, onChange: onChange };
        listeners.push(entry);
        call('subscribeRoom', [code]).catch(function () {});
        setTimeout(function () {
          if (typeof onStatus === 'function') {
            try { onStatus('SUBSCRIBED'); } catch (e) {}
          }
        }, 0);
        return function () {
          const i = listeners.indexOf(entry);
          if (i >= 0) listeners.splice(i, 1);
          call('unsubscribe', [code]).catch(function () {});
        };
      },
      fullId: function (code) { return 'hg-' + code; },
      shortId: function (id) { return String(id || '').replace(/^hg-/, ''); },
      errorText: function (e, fb) { return (e && e.message) || fb || '网络异常，请稍后再试'; },
      isMissingRoomError: function (e) { return !!(e && e.code === 'PGRST116'); }
    };
    window.__CD_FAKE_NET__ = { room: room };
  })();
};

/* ---------- 页面辅助 ---------- */

async function openPlayer(browser, server, tag, base) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true
  });
  await context.addInitScript({ content: '(' + FAKE_CLIENT_SOURCE.toString() + ')();' });
  // 联机 E2E 聚焦 2D 热点与同步流程，强制 2D 场景；全景层由 test-e2e.js 单独覆盖。
  await context.addInitScript(function () {
    try {
      localStorage.setItem('co-detectives-pano', '0');
      localStorage.setItem('co-detectives-room3d', '0');
    } catch (e) {}
  });
  await context.exposeBinding('__fakeCall', async function (source, method, args) {
    return await server.handle(method, args, tag);
  });
  const page = await context.newPage();
  server.registerClient(page, tag);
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
  page.on('dialog', function (d) { d.accept(); });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  return { page: page, context: context, problems: problems, tag: tag };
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

async function waitClock(page, expected, timeout) {
  await page.waitForFunction(function (exp) {
    const el = document.querySelector('.pill-clock b');
    return !!el && el.textContent.trim() === String(exp);
  }, expected, { timeout: timeout || 6000 });
}

async function waitEvidenceCount(page, expected, timeout) {
  await page.waitForFunction(function (exp) {
    const el = document.querySelector('.stat-pills .pill-btn b');
    return !!el && el.textContent.trim() === String(exp);
  }, expected, { timeout: timeout || 6000 });
}

async function waitLocation(page, name, timeout) {
  await page.waitForFunction(function (n) {
    const el = document.querySelector('.scene-caption h2');
    return !!el && el.textContent.trim() === n;
  }, name, { timeout: timeout || 6000 });
}

async function waitNoModal(page, timeout) {
  await page.waitForFunction(function () {
    return !document.querySelector('#modal-root .sheet');
  }, null, { timeout: timeout || 3000 });
}

async function closeModal(page) {
  await page.click('#modal-root .sheet-close');
  await waitNoModal(page);
}

async function updateCount(server, tag) {
  return server.stats[tag] ? server.stats[tag].updateState : 0;
}

async function waitOxygenRestored(page, timeout) {
  await page.waitForFunction(function () {
    const pill = document.querySelector('.pill-clock.pill-oxygen.is-restored');
    const b = pill && pill.querySelector('b');
    return !!b && b.textContent.trim() === '已恢复';
  }, null, { timeout: timeout || 8000 });
}

async function waitItemState(page, itemId, owned, timeout) {
  await page.waitForFunction(function (p) {
    const el = document.querySelector('.item-slot[data-item="' + p.id + '"]');
    if (!el) return false;
    return p.owned ? el.classList.contains('is-owned') : !el.classList.contains('is-owned');
  }, { id: itemId, owned: !!owned }, { timeout: timeout || 8000 });
}

async function itemBarCountText(page) {
  return (await page.locator('[data-item-bar] .item-bar-head small').innerText()).replace(/\s+/g, ' ').trim();
}

async function onlineMove(hostPage, guestPage, locId, locName, oxygen) {
  await hostPage.click('.loc-tab[data-location="' + locId + '"]');
  await hostPage.waitForSelector('#modal-root [data-act="propose-move"]', { timeout: 6000 });
  await hostPage.click('#modal-root [data-act="propose-move"]');
  await guestPage.waitForSelector('.proposal-bar [data-act="confirm-move"]', { timeout: 8000 });
  await guestPage.click('.proposal-bar [data-act="confirm-move"]');
  await waitLocation(hostPage, locName, 8000);
  await waitLocation(guestPage, locName, 8000);
  if (oxygen !== undefined && oxygen !== null) {
    await waitClock(hostPage, oxygen, 8000);
    await waitClock(guestPage, oxygen, 8000);
  }
  await hostPage.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
  await guestPage.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
  await hostPage.waitForFunction(function () { return !document.querySelector('.scene-transition'); }, null, { timeout: 4000 });
  await guestPage.waitForFunction(function () { return !document.querySelector('.scene-transition'); }, null, { timeout: 4000 });
}

/* ---------- 主流程 ---------- */

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/co-detectives/index_ol.html';

  const browser = await chromium.launch({ headless: true });
  const fake = createFakeServer();
  let host, guest, invitee, c3host, c3guest;

  try {
    host = await openPlayer(browser, fake, 'host', base);
    guest = await openPlayer(browser, fake, 'guest', base);
    const H = host.page;
    const G = guest.page;

    /* ---------- 0. 案卷选择 ---------- */
    section('0. 案卷选择页');
    await H.waitForSelector('.cases-page', { timeout: 6000 });
    await G.waitForSelector('.cases-page', { timeout: 6000 });
    check(await H.locator('.case-card').count() === 3, '联机入口展示全部三卷案卷选择瀑布流');
    check((await H.locator('.case-card-title').first().innerText()).indexOf('雨夜书房') >= 0, '案卷卡片展示标题');
    check((await H.locator('.case-card-intro').first().innerText()).length > 20, '案卷卡片展示简介');
    check(await H.locator('.case-card .case-card-art').count() === 3, '每张案卷卡片展示缩略图');
    check((await H.locator('.case-card[data-case="zero-shelter"] .case-card-title').innerText()).indexOf('零号避难所') >= 0, '案卷选择页列出零号避难所');
    check((await H.locator('.case-card[data-case="xiuchun-dao"] .case-card-title').innerText()).indexOf('绣春刀') >= 0, '案卷选择页列出绣春刀');
    await noOverflow(H, '案卷选择页（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-cases.png') });
    await H.click('.case-card[data-case="rainy-study"]');
    await G.click('.case-card[data-case="rainy-study"]');

    /* ---------- 1. 联机首页 / 房间设置页 ---------- */
    section('1. 联机首页与房间设置页');
    await H.waitForSelector('[data-act="online-open-entry"]', { timeout: 6000 });
    await G.waitForSelector('[data-act="online-open-entry"]', { timeout: 6000 });
    check(H.url().indexOf('case=rainy-study') >= 0, '选定案卷后联机首页 URL 带上 case 参数');
    check(await H.locator('form[data-form="online-create"]').count() === 0, '联机首页不再内嵌创建房间表单');
    check(await H.locator('form[data-form="online-join"]').count() === 0, '联机首页不再内嵌加入房间表单');
    check(await H.locator('.online-entry').count() === 0, '联机首页不展示房间操作区');
    check((await H.locator('.landing-credit').textContent()) === '@imStar100', '联机首页底部展示 @imStar100 落款');
    check(await H.locator('.landing-roles .landing-role').count() === 4, '联机首页展示 4 种身份');
    check(await G.locator('.meta-chip').count() >= 3, '联机首页展示人数/时长等标签');
    check(await H.locator('.online-landing [data-act="toggle-music"]').count() === 1, '联机首页顶部提供音乐开关按钮');
    await noOverflow(H, '联机首页（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-landing.png') });
    const bgmState = await H.evaluate(function () {
      const a = document.getElementById('case-bgm');
      return a ? { loop: a.loop, src: decodeURI(a.src || ''), paused: a.paused } : null;
    });
    check(!!bgmState && bgmState.loop === true, '进入联机首页自动创建循环背景音乐');
    check(!!bgmState && bgmState.src.indexOf('assets/case-001/Rain in the Old Study.m4a') >= 0, '背景音乐加载 case1 的 BGM 文件');
    check(!!bgmState && bgmState.paused === false, '进入联机首页自动播放背景音乐');
    await H.click('.online-landing [data-act="toggle-music"]');
    check(await H.evaluate(function () { return localStorage.getItem('co-detectives-music'); }) === 'off', '点击音乐按钮可关闭背景音乐');
    check(await H.evaluate(function () { return document.getElementById('case-bgm').paused; }) === true, '关闭后背景音乐暂停');
    check(await H.locator('.online-landing [data-act="toggle-music"]').getAttribute('aria-pressed') === 'false', '音乐按钮显示关闭状态');
    await H.click('.online-landing [data-act="toggle-music"]');
    check(await H.evaluate(function () { return localStorage.getItem('co-detectives-music'); }) === 'on', '再次点击音乐按钮可开启背景音乐');
    check(await H.evaluate(function () { return !document.getElementById('case-bgm').paused; }) === true, '重新开启后背景音乐继续播放');

    await H.click('[data-act="online-open-entry"]');
    await G.click('[data-act="online-open-entry"]');
    await H.waitForSelector('.online-entry', { timeout: 6000 });
    await G.waitForSelector('.online-entry', { timeout: 6000 });
    check(await H.locator('form[data-form="online-create"]').count() === 1, '房间设置页提供创建房间表单');
    check(await H.locator('form[data-form="online-join"]').count() === 1, '房间设置页提供加入房间表单');
    check(await H.locator('[data-act="online-home"]').count() === 1, '房间设置页提供返回首页按钮');
    check((await H.locator('.landing-credit').textContent()) === '@imStar100', '房间设置页底部展示 @imStar100 落款');
    await noOverflow(H, '房间设置页（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-entry.png') });
    await H.click('[data-act="online-home"]');
    await H.waitForSelector('[data-act="online-open-entry"]', { timeout: 6000 });
    check(await H.locator('.online-entry').count() === 0, '从房间设置页可返回联机首页');
    await H.click('[data-act="online-open-entry"]');
    await H.waitForSelector('.online-entry', { timeout: 6000 });

    /* ---------- 2. 创建房间 / 加入等待室 ---------- */
    section('2. 创建与加入等待室');
    await H.fill('#onlineCreateName', '甲');
    await H.click('form[data-form="online-create"] button[type="submit"]');
    await H.waitForSelector('.room-code', { timeout: 6000 });
    const code = (await H.locator('.room-code').textContent()).trim();
    check(/^\d{4}$/.test(code), '房间号为 4 位数字（实际 ' + code + '）');
    const inviteLink = await H.locator('.invite-input').inputValue();
    check(inviteLink.indexOf('room=' + code) >= 0, '邀请链接包含房间号');
    check(inviteLink.indexOf('case=rainy-study') >= 0, '邀请链接包含当前案卷');
    invitee = await openPlayer(browser, fake, 'invitee', inviteLink);
    await invitee.page.waitForSelector('.online-entry', { timeout: 6000 });
    check(await invitee.page.locator('.cases-page').count() === 0, '分享链接跳过案卷选择页');
    check((await invitee.page.locator('#onlineJoinCode').inputValue()) === code, '分享链接直达案卷房间设置页并预填房间号');
    check((await invitee.page.title()).indexOf('雨夜书房') >= 0, '分享链接落地页标题为已选案卷');
    check(await H.locator('.seat-card:not(.empty)').count() === 1, '等待室初始只有房主 1 人');
    check(await H.locator('.seat-card .seat-tag').first().textContent() === '房主', '座位 0 标记为房主');
    check(await H.locator('.seat-role').count() === 0, '等待室不预先展示身份');
    check((await H.locator('.seat-card .seat-roles').first().innerText()).indexOf('开局后随机分配身份') >= 0, '等待室提示开局后随机分配身份');
    check((await H.locator('.wait-roles-note').innerText()).indexOf('开局时由房主随机分配') >= 0, '等待室说明身份开局随机分配');
    check(await H.locator('[data-act="online-start"]').isEnabled(), '房主可以开始调查');

    await G.fill('#onlineJoinName', '乙');
    await G.fill('#onlineJoinCode', code);
    await G.click('form[data-form="online-join"] button[type="submit"]');
    await G.waitForSelector('.room-code', { timeout: 6000 });
    check((await G.locator('.room-code').textContent()).trim() === code, '成员进入同一房间号');

    await H.waitForFunction(function () {
      return document.querySelectorAll('.seat-card:not(.empty)').length === 2;
    }, null, { timeout: 6000 });
    check(await H.locator('.seat-card:not(.empty)').count() === 2, '房主实时看到第 2 位成员');
    const hostSeatsText = await H.locator('.seat-list').innerText();
    check(hostSeatsText.indexOf('甲') >= 0 && hostSeatsText.indexOf('乙') >= 0, '房主等待室展示双方昵称');
    const guestSeatsText = await G.locator('.seat-list').innerText();
    check(guestSeatsText.indexOf('甲') >= 0 && guestSeatsText.indexOf('乙') >= 0, '成员等待室展示双方昵称');
    check(await G.locator('.seat-card.is-me .seat-name').innerText().then(function (t) { return t.indexOf('乙') >= 0; }), '成员自己座位高亮');
    check(await H.locator('.seat-role').count() === 0, '2 人等待室仍不预先展示身份');
    const waitingRolesText = await H.locator('.seat-list').innerText();
    check(waitingRolesText.indexOf('开局后随机分配身份') >= 0, '2 人等待室每位成员都提示开局后随机分配');
    check((await H.locator('[data-act="online-start"]').textContent()).indexOf('2 人') >= 0, '房主开始按钮显示人数');
    check(await G.locator('[data-act="online-start"]').count() === 0, '成员端没有开始按钮');
    check(await G.locator('.wait-nonhost').count() === 1, '成员端提示等待房主');
    check(await H.locator('.online-wait-page [data-act="toggle-music"]').count() === 1, '等待室顶部保留音乐开关按钮');
    await noOverflow(H, '等待室（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-waiting.png') });

    /* ---------- 3. 开局同步 ---------- */
    section('3. 房主开局，双端同步进入现场');
    await H.click('[data-act="online-start"]');
    await H.waitForSelector('.online-strip', { timeout: 6000 });
    await G.waitForSelector('.online-strip', { timeout: 6000 });
    check(await H.locator('.topbar [data-act="toggle-music"]').count() === 1, '调查现场顶部保留音乐开关按钮');
    const stripLayout = await H.evaluate(function () {
      const topbar = document.querySelector('.topbar');
      const strip = document.querySelector('.online-strip');
      if (!topbar || !strip) return null;
      const tr = topbar.getBoundingClientRect();
      const sr = strip.getBoundingClientRect();
      return {
        topbarPosition: getComputedStyle(topbar).position,
        stripPosition: getComputedStyle(strip).position,
        overlap: sr.top < tr.bottom - 1
      };
    });
    check(stripLayout && stripLayout.topbarPosition === 'sticky' && stripLayout.stripPosition !== 'sticky', '仅顶栏吸顶，联机条不参与吸顶竞争');
    check(stripLayout && !stripLayout.overlap, '联机条位于顶栏下方且不重叠');
    check((await H.locator('.online-room b').textContent()).trim() === code, '房主进入现场后顶部显示房间号');
    check((await G.locator('.online-room b').textContent()).trim() === code, '成员进入现场后顶部显示房间号');
    check((await H.locator('.online-me-name').textContent()).trim() === '甲', '房主顶部显示自己昵称');
    check((await G.locator('.online-me-name').textContent()).trim() === '乙', '成员顶部显示自己昵称');
    check(await H.locator('.online-me .role-chip').count() === 2, '2 人局房主持有 2 个身份标记');
    check(await G.locator('.online-me .role-chip').count() === 2, '2 人局成员持有 2 个身份标记');
    const hostRoleTitles = await H.locator('.online-me .role-chip').evaluateAll(function (els) {
      return els.map(function (e) { return e.getAttribute('title'); }).join(',');
    });
    const guestRoleTitles = await G.locator('.online-me .role-chip').evaluateAll(function (els) {
      return els.map(function (e) { return e.getAttribute('title'); }).join(',');
    });
    check(hostRoleTitles !== guestRoleTitles, '双端身份分配不同');
    const hostRoles = hostRoleTitles.split(',');
    const guestRoles = guestRoleTitles.split(',');
    const allRoles = hostRoles.concat(guestRoles);
    check(hostRoles.length === 2 && guestRoles.length === 2, '开局后双方各持有 2 个身份标记');
    check(hostRoles.every(function (r) { return guestRoles.indexOf(r) < 0; }), '双方身份互不重复');
    check(['警探', '法医', '鉴证', '走访'].every(function (r) { return allRoles.indexOf(r) >= 0; }), '双端身份并集覆盖全部四份身份');
    await waitLocation(H, '书房');
    await waitLocation(G, '书房');
    await waitClock(H, 0);
    await waitClock(G, 0);
    await noOverflow(H, '联机现场（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-play-start.png') });

    /* ---------- 4. 本地交互不产生网络写入 ---------- */
    section('4. 本地界面操作不产生状态写入');
    const preLocalH = await updateCount(fake, 'host');
    const preLocalG = await updateCount(fake, 'guest');
    await H.click('.bottom-nav [data-act="open-board"]');
    await H.waitForSelector('#modal-root .sheet');
    await H.click('#modal-root [data-act="board-tab"][data-tab="inference"]');
    await H.click('#modal-root [data-act="board-tab"][data-tab="evidence"]');
    await closeModal(H);
    await H.click('[data-act="open-roles"]');
    await H.waitForSelector('#modal-root .sheet');
    await closeModal(H);
    await H.click('.topbar [data-act="open-help"]');
    await H.waitForSelector('#modal-root .sheet');
    await closeModal(H);
    await H.click('.strip-btn[data-act="open-team"]');
    await H.waitForSelector('#modal-root .sheet');
    check(await H.locator('.team-row').count() === 2, '小队弹层展示 2 位成员');
    await closeModal(H);
    await H.click('.strip-btn[data-act="open-feed"]');
    await H.waitForSelector('#modal-root .sheet');
    await closeModal(H);
    await G.click('.bottom-nav [data-act="open-board"]');
    await G.waitForSelector('#modal-root .sheet');
    await closeModal(G);
    await sleep(320);
    check((await updateCount(fake, 'host')) === preLocalH, '房主本地界面操作不写入房间状态');
    check((await updateCount(fake, 'guest')) === preLocalG, '成员本地界面操作不写入房间状态');

    /* ---------- 5. 身份门禁 ---------- */
    section('5. 身份门禁与角色视角');
    const hostIsForensic = hostRoles.indexOf('法医') >= 0;
    const F = hostIsForensic ? H : G;
    const E = hostIsForensic ? G : H;
    const fLabel = hostIsForensic ? '房主' : '成员';
    const eLabel = hostIsForensic ? '成员' : '房主';
    await E.click('.hotspot[data-hotspot="study-body"]');
    await E.waitForSelector('#modal-root .sheet');
    check(await E.locator('#modal-root .role-required.blocked').count() === 1, eLabel + '无法搜查法医热点');
    check(await E.locator('#modal-root [data-act="do-search"]').count() === 0, '无身份时不显示搜查按钮');
    check(await E.locator('#modal-root .role-wait-hint').count() === 1, '无身份时提示可让队友代查');
    const blockedText = await E.locator('#modal-root .sheet').innerText();
    check(blockedText.indexOf('法医') >= 0, '门禁提示说明需要法医身份');
    await closeModal(E);

    await F.click('.hotspot[data-hotspot="study-body"]');
    await F.waitForSelector('#modal-root .sheet');
    check(await F.locator('#modal-root .role-required:not(.blocked)').count() === 1, fLabel + '（法医）可搜查法医热点');
    check(await F.locator('#modal-root [data-act="do-search"]').count() === 1, '法医看到搜查按钮');
    await closeModal(F);

    /* ---------- 6. 并发采集合并 ---------- */
    section('6. 双端并发采集与证据板共享');
    await F.click('.hotspot[data-hotspot="study-body"]');
    await F.waitForSelector('#modal-root [data-act="do-search"]');
    await E.click('.hotspot[data-hotspot="study-desk"]');
    await E.waitForSelector('#modal-root [data-act="do-search"]');
    check(await E.locator('#modal-root [data-act="do-search"]').count() === 1, eLabel + '（鉴证）可搜查鉴证热点');
    await Promise.all([
      F.click('#modal-root [data-act="do-search"]'),
      E.click('#modal-root [data-act="do-search"]')
    ]);
    await H.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await G.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 6, 8000);
    await waitClock(G, 6, 8000);
    await waitEvidenceCount(H, 2, 8000);
    await waitEvidenceCount(G, 2, 8000);
    check((await H.locator('.pill-clock b').textContent()).trim() === '6', '双端并发搜查合并后时钟为 6（3+3）');
    check((await G.locator('.pill-clock b').textContent()).trim() === '6', '成员端时钟合并为 6');
    check((await H.locator('.stat-pills .pill-btn b').textContent()).trim() === '2', '房主证物数合并为 2');
    check((await G.locator('.stat-pills .pill-btn b').textContent()).trim() === '2', '成员证物数合并为 2');
    check((await H.locator('.hotspot[data-hotspot="study-body"]').getAttribute('class')).indexOf('is-searched') >= 0, '房主热点显示已搜查');
    check((await G.locator('.hotspot[data-hotspot="study-body"]').getAttribute('class')).indexOf('is-searched') >= 0, '成员端同步显示房主搜查过的热点');
    await closeModal(H);
    await closeModal(G);

    // 成员端收到队友动态未读与提示
    await G.waitForFunction(function () {
      const el = document.querySelector('[data-feed-unread]');
      return !!el && Number(el.textContent.trim()) >= 1;
    }, null, { timeout: 6000 });
    check(Number((await G.locator('[data-feed-unread]').textContent()).trim()) >= 1, '成员端动态显示未读角标');
    await G.click('.strip-btn[data-act="open-feed"]');
    await G.waitForSelector('#modal-root .feed-list');
    const feedText = await G.locator('#modal-root .feed-list').innerText();
    check(feedText.indexOf('搜查了「遗体」') >= 0, '共享动态记录房主搜查');
    check(feedText.indexOf('搜查了「书桌上的镇纸」') >= 0, '共享动态记录成员搜查');
    check(feedText.indexOf('甲') >= 0 && feedText.indexOf('乙') >= 0, '共享动态标注行动成员');
    check((await G.locator('[data-feed-unread]').textContent()).trim() === '', '打开动态后未读角标清空');
    await closeModal(G);

    // 成员端证据板同步到两条证物
    await G.click('.bottom-nav [data-act="open-board"]');
    await G.waitForSelector('#modal-root .sheet');
    check(await G.locator('#modal-root .ev-tile[data-evidence="E01"]').count() === 1, '成员证据板出现房主发现的 E01');
    check(await G.locator('#modal-root .ev-tile[data-evidence="E06"]').count() === 1, '成员证据板出现自己发现的 E06');
    await G.click('#modal-root .ev-tile[data-evidence="E01"]');
    await G.waitForSelector('#modal-root .ev-detail-name');
    const evAdded = await G.locator('#modal-root .ev-added').innerText();
    const finderName = hostIsForensic ? '甲' : '你';
    check(evAdded.indexOf(finderName) >= 0, '证物详情标注发现者（' + finderName + '）');
    await G.screenshot({ path: path.join(SHOTS, 'online-evidence-board.png') });
    // 返回并关闭所有弹层
    while (await G.locator('#modal-root .sheet').count() > 0) {
      await G.keyboard.press('Escape');
      await sleep(60);
    }
    await waitNoModal(G);
    // 关闭房主仍打开的搜查弹层
    if (await H.locator('#modal-root .sheet').count() > 0) await closeModal(H);

    /* ---------- 7. 换场提议：撤销 ---------- */
    section('7. 换场提议与撤销');
    const inspectorPage = hostRoles.indexOf('警探') >= 0 ? H : G;
    await inspectorPage.click('.hotspot[data-hotspot="study-door"]');
    await inspectorPage.waitForSelector('#modal-root [data-act="do-search"]');
    await inspectorPage.click('#modal-root [data-act="do-search"]');
    await inspectorPage.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 9, 8000);
    await waitClock(G, 9, 8000);
    await waitEvidenceCount(H, 3, 8000);
    await waitEvidenceCount(G, 3, 8000);
    await closeModal(inspectorPage);
    await H.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="corridor"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    await G.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="corridor"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    check(true, '获得 E01/E03 后双端二楼走廊顺序解锁');

    // 顺序未解锁的客厅点击后只提示，不打开换场提议
    check(await H.locator('.loc-tab.is-room-locked[data-location="parlor"]').count() === 1, '未搜完走廊前客厅显示顺序未解锁');
    await H.click('.loc-tab[data-location="parlor"]');
    await H.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('客厅') >= 0 && t.textContent.indexOf('解锁') >= 0;
    }, null, { timeout: 4000 });
    check(await H.locator('#modal-root [data-act="propose-move"]').count() === 0 && await H.locator('.proposal-bar').count() === 0, '顺序未解锁地点不能发起换场提议');
    await waitLocation(H, '书房');
    await waitClock(H, 9);

    await H.click('.loc-tab[data-location="corridor"]');
    await H.waitForSelector('#modal-root [data-act="propose-move"]');
    check((await H.locator('#modal-root .proposal-lead').innerText()).indexOf('二楼走廊') >= 0, '前往弹层说明目的地与全员确认规则');
    await H.click('#modal-root [data-act="propose-move"]');
    await H.waitForSelector('.proposal-bar', { timeout: 4000 });
    await G.waitForSelector('.proposal-bar', { timeout: 6000 });
    const gBarText = await G.locator('.proposal-bar').innerText();
    check(gBarText.indexOf('甲') >= 0 && gBarText.indexOf('二楼走廊') >= 0, '成员端看到房主前往二楼走廊的提议');
    check(gBarText.indexOf('1/2') >= 0, '提议显示已确认 1/2');
    await waitLocation(H, '书房');
    await waitLocation(G, '书房');
    await waitClock(H, 9);
    await waitClock(G, 9);
    check(await G.locator('.proposal-actions [data-act="confirm-move"]').count() === 1, '成员端提供确认前往按钮');
    check(await H.locator('.proposal-actions [data-act="cancel-move"]').count() === 1, '提议者端提供撤销按钮');

    await H.click('.proposal-actions [data-act="cancel-move"]');
    await H.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
    await G.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 6000 });
    await sleep(260);
    await waitLocation(H, '书房');
    await waitLocation(G, '书房');
    await waitClock(H, 9);
    await waitClock(G, 9);
    check(true, '撤销提议后双端仍在书房且未计时');

    /* ---------- 8. 全员确认换场 + 过渡动画 ---------- */
    section('8. 全员确认换场与过渡动画');
    await H.click('.loc-tab[data-location="corridor"]');
    await H.waitForSelector('#modal-root [data-act="propose-move"]');
    await H.click('#modal-root [data-act="propose-move"]');
    await H.waitForSelector('.proposal-bar', { timeout: 4000 });
    await G.waitForSelector('.proposal-bar', { timeout: 6000 });
    const gBar2 = await G.locator('.proposal-bar').innerText();
    check(gBar2.indexOf('二楼走廊') >= 0, '成员端看到前往二楼走廊的提议');
    // 确认前双端仍在书房
    await sleep(220);
    await waitLocation(H, '书房');
    await waitLocation(G, '书房');
    await waitClock(H, 9);
    await waitClock(G, 9);

    await G.click('.proposal-actions [data-act="confirm-move"]');
    // 成员端点击确认后立即出现过渡遮罩
    await G.waitForSelector('.scene-transition', { timeout: 3000 });
    const gStName = await G.locator('.scene-transition .st-name').innerText();
    const gStKicker = await G.locator('.scene-transition .st-kicker').innerText();
    check(gStName.trim() === '二楼走廊', '成员端过渡动画显示新场景名');
    check(gStKicker.trim() === '共同前往', '过渡动画标注共同前往');
    await G.screenshot({ path: path.join(SHOTS, 'online-transition.png') });
    // 房主端收到同步后同样出现过渡
    await H.waitForSelector('.scene-transition', { timeout: 6000 });
    check((await H.locator('.scene-transition .st-name').innerText()).trim() === '二楼走廊', '房主端过渡动画显示新场景名');
    await waitLocation(H, '二楼走廊', 6000);
    await waitLocation(G, '二楼走廊', 6000);
    await waitClock(H, 12, 6000);
    await waitClock(G, 12, 6000);
    await H.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
    await G.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
    check((await H.locator('.pill-clock b').textContent()).trim() === '12', '换场后双端时钟为 12（首次前往 +3）');
    check((await G.locator('.pill-clock b').textContent()).trim() === '12', '成员端换场时钟为 12');
    check((await H.locator('.loc-tab.active .loc-tab-name').innerText()).trim() === '二楼走廊', '房主端地点标签激活新场景');
    check((await G.locator('.loc-tab.active .loc-tab-name').innerText()).trim() === '二楼走廊', '成员端地点标签激活新场景');
    await sleep(1300);
    check(await H.locator('.scene-transition').count() === 0, '房主端过渡动画自动移除');
    check(await G.locator('.scene-transition').count() === 0, '成员端过渡动画自动移除');

    /* ---------- 9. 单次动作只写一次网络 ---------- */
    section('9. 防抖合并与减少网络写入');
    // 打开走廊热点弹层但先不搜查（不产生写入）
    const preOpenH = await updateCount(fake, 'host');
    const preOpenG = await updateCount(fake, 'guest');
    await H.click('.hotspot[data-hotspot="corridor-photo"]');
    await H.waitForSelector('#modal-root [data-act="do-search"]');
    await sleep(260);
    check((await updateCount(fake, 'host')) === preOpenH, '仅打开检查点弹层不写入状态');
    check((await updateCount(fake, 'guest')) === preOpenG, '打开弹层不引发队友写入');
    await H.click('#modal-root [data-act="do-search"]');
    await H.waitForFunction(function () {
      return document.querySelector('.hotspot[data-hotspot="corridor-photo"]').classList.contains('is-searched');
    }, null, { timeout: 4000 });
    await G.waitForFunction(function () {
      return document.querySelector('.hotspot[data-hotspot="corridor-photo"]').classList.contains('is-searched');
    }, null, { timeout: 6000 });
    await waitClock(H, 15, 6000);
    await waitClock(G, 15, 6000);
    await sleep(300);
    check((await updateCount(fake, 'host')) - preOpenH === 1, '一次搜查只产生一次状态写入（实际 ' + ((await updateCount(fake, 'host')) - preOpenH) + ' 次）');
    check((await updateCount(fake, 'guest')) === preOpenG, '成员端仅接收同步，不重复写入');
    if (await H.locator('#modal-root .sheet').count() > 0) await closeModal(H);

    /* ---------- 10. 刷新恢复 ---------- */
    section('10. 成员端刷新恢复联机现场');
    await G.reload({ waitUntil: 'domcontentloaded' });
    await G.waitForSelector('.online-strip', { timeout: 8000 });
    check((await G.locator('.online-room b').textContent()).trim() === code, '刷新后恢复房间号');
    check((await G.locator('.online-me-name').textContent()).trim() === '乙', '刷新后恢复成员昵称');
    check(await G.locator('.online-me .role-chip').count() === 2, '刷新后恢复成员身份标记');
    await waitLocation(G, '二楼走廊', 6000);
    await waitClock(G, 15, 6000);
    await waitEvidenceCount(G, 3, 6000);
    // 刷新后已搜查状态仍保留
    await G.click('.hotspot[data-hotspot="corridor-photo"]');
    await G.waitForSelector('#modal-root .sheet');
    check(await G.locator('#modal-root [data-act="do-search"]').count() === 0, '刷新后已搜查检查点不再显示搜查按钮');
    check((await G.locator('#modal-root .sheet').innerText()).length > 10, '刷新后仍能查看已搜查检查点');
    await closeModal(G);

    /* ---------- 11. 小队面板 / 窄屏 ---------- */
    section('11. 小队面板与窄屏检查');
    await G.click('.strip-btn[data-act="open-team"]');
    await G.waitForSelector('#modal-root .team-row');
    const teamRows = await G.locator('#modal-root .team-row').count();
    check(teamRows === 2, '小队面板列出 2 位成员');
    const teamText = await G.locator('#modal-root .sheet').innerText();
    check(teamText.indexOf('甲') >= 0 && teamText.indexOf('乙') >= 0, '小队面板展示成员昵称');
    check(teamText.indexOf('警探') >= 0 && teamText.indexOf('走访') >= 0, '小队面板展示身份分配');
    check(await G.locator('#modal-root .team-progress').count() === 1, '小队面板展示进度汇总');
    await closeModal(G);

    await G.setViewportSize({ width: 320, height: 720 });
    await sleep(120);
    await noOverflow(G, '联机现场（320px）');
    await G.setViewportSize({ width: 390, height: 844 });

    /* ---------- 12. 房主离开解散 ---------- */
    section('12. 房主离开解散房间');
    await H.click('.strip-btn[data-act="open-team"]');
    await H.waitForSelector('#modal-root [data-act="online-leave"]');
    await H.click('#modal-root [data-act="online-leave"]');
    await H.waitForSelector('.online-entry', { timeout: 6000 });
    check(await H.locator('.online-entry').count() === 1, '房主离开后回到房间设置页');
    await G.waitForSelector('.online-entry', { timeout: 8000 });
    check(await G.locator('.online-entry').count() === 1, '成员端收到解散并回到房间设置页');
    const toastText = await G.locator('#toast').textContent();
    check(toastText.indexOf('房主已离开') >= 0, '成员端提示房主已离开（实际：' + toastText + '）');

    /* ---------- 13. 零号避难所：案卷选择与房间创建 ---------- */
    section('13. 零号避难所：案卷选择与邀请链接');
    await H.click('.online-entry-page [data-act="online-home"]');
    await G.click('.online-entry-page [data-act="online-home"]');
    await H.waitForSelector('.online-landing', { timeout: 6000 });
    await G.waitForSelector('.online-landing', { timeout: 6000 });
    await H.click('.online-landing [data-act="cases-home"]');
    await G.click('.online-landing [data-act="cases-home"]');
    await H.waitForSelector('.cases-page', { timeout: 6000 });
    await G.waitForSelector('.cases-page', { timeout: 6000 });
    check(await H.locator('.case-card').count() === 3, '返回案卷选择页仍展示三卷案卷');
    check((await H.locator('.case-card[data-case="zero-shelter"] .case-card-title').innerText()).indexOf('零号避难所') >= 0, '案卷选择页展示零号避难所标题');
    check((await H.locator('.case-card[data-case="zero-shelter"] .case-card-intro').innerText()).length > 20, '零号避难所卡片展示简介');
    await noOverflow(H, '案卷选择页-三卷（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-zero-cases.png') });

    await H.click('.case-card[data-case="zero-shelter"]');
    await G.click('.case-card[data-case="zero-shelter"]');
    await H.waitForSelector('.online-landing [data-act="online-open-entry"]', { timeout: 6000 });
    await G.waitForSelector('.online-landing [data-act="online-open-entry"]', { timeout: 6000 });
    check(H.url().indexOf('case=zero-shelter') >= 0, '选定零号避难所后联机首页 URL 带上 case=zero-shelter');
    check((await H.locator('.landing-title').innerText()).trim() === '零号避难所', '联机首页标题为零号避难所');
    check(await H.locator('.landing-roles .landing-role').count() === 4, '零号避难所联机首页展示 4 种身份');
    check((await H.locator('.meta-chip').allInnerTexts()).join('|').indexOf('1~4 人联机') >= 0, '零号避难所联机首页展示联机人数标签');
    check(await H.locator('.online-landing [data-act="toggle-music"]').count() === 1, '零号避难所联机大厅显示音乐开关按钮');
    const bgm2State = await H.evaluate(function () {
      const a = document.getElementById('case-bgm');
      return a ? { loop: a.loop, src: decodeURI(a.src || ''), paused: a.paused } : null;
    });
    check(!!bgm2State && bgm2State.loop === true, '进入零号避难所联机大厅自动创建循环背景音乐');
    check(!!bgm2State && bgm2State.src.indexOf('assets/case-002/Zero Shelter.m4a') >= 0, '零号避难所联机大厅加载对应 BGM');
    check(!!bgm2State && bgm2State.paused === false, '进入零号避难所联机大厅自动播放背景音乐');
    await noOverflow(H, '零号避难所联机首页（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-zero-landing.png') });

    await H.click('[data-act="online-open-entry"]');
    await G.click('[data-act="online-open-entry"]');
    await H.waitForSelector('.online-entry', { timeout: 6000 });
    await G.waitForSelector('.online-entry', { timeout: 6000 });
    await H.fill('#onlineCreateName', '甲');
    await H.click('form[data-form="online-create"] button[type="submit"]');
    await H.waitForSelector('.room-code', { timeout: 6000 });
    const code2 = (await H.locator('.room-code').textContent()).trim();
    check(/^\d{4}$/.test(code2), '零号避难所房间号为 4 位数字（实际 ' + code2 + '）');
    const inviteLink2 = await H.locator('.invite-input').inputValue();
    check(inviteLink2.indexOf('room=' + code2) >= 0, '零号避难所邀请链接包含房间号');
    check(inviteLink2.indexOf('case=zero-shelter') >= 0, '零号避难所邀请链接包含 case=zero-shelter');

    await invitee.page.goto(inviteLink2, { waitUntil: 'domcontentloaded' });
    await invitee.page.waitForSelector('.online-entry', { timeout: 6000 });
    check(await invitee.page.locator('.cases-page').count() === 0, '零号避难所分享链接跳过案卷选择页');
    check((await invitee.page.locator('#onlineJoinCode').inputValue()) === code2, '零号避难所分享链接预填房间号');
    check((await invitee.page.title()).indexOf('零号避难所') >= 0, '零号避难所分享链接落地页标题正确');

    await G.fill('#onlineJoinName', '乙');
    await G.fill('#onlineJoinCode', code2);
    await G.click('form[data-form="online-join"] button[type="submit"]');
    await G.waitForSelector('.room-code', { timeout: 6000 });
    check((await G.locator('.room-code').textContent()).trim() === code2, '成员进入零号避难所房间');
    await H.waitForFunction(function () {
      return document.querySelectorAll('.seat-card:not(.empty)').length === 2;
    }, null, { timeout: 6000 });
    check(await H.locator('.seat-card:not(.empty)').count() === 2, '零号避难所等待室实时显示 2 名成员');
    check(await H.locator('[data-act="online-start"]').isEnabled(), '零号避难所房主可以开始调查');
    await noOverflow(H, '零号避难所等待室（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-zero-waiting.png') });

    await H.click('[data-act="online-start"]');
    await H.waitForSelector('.online-strip', { timeout: 6000 });
    await G.waitForSelector('.online-strip', { timeout: 6000 });
    await waitLocation(H, '中央控制室', 6000);
    await waitLocation(G, '中央控制室', 6000);
    await waitClock(H, 130, 6000);
    await waitClock(G, 130, 6000);
    check(await H.locator('[data-item-bar] .item-slot').count() === 4, '零号避难所现场显示 4 格道具栏');
    check((await itemBarCountText(H)) === '0 / 4', '开局道具栏持有数为 0 / 4');
    check(await H.locator('.loc-tab[data-location="abandoned"]').getAttribute('class').then(function (c) { return c.indexOf('is-locked') >= 0; }), 'B2 废弃区初始显示门禁锁定');
    check(await G.locator('.loc-tab[data-location="abandoned"]').getAttribute('class').then(function (c) { return c.indexOf('is-locked') >= 0; }), '成员端同步显示 B2 废弃区锁定');
    await H.click('.scene-tip [data-act="toggle-scene-tip"]');
    check(await H.locator('.scene-tip.is-collapsed').count() === 1 && await H.locator('.scene-tip-body').isHidden(), '联机现场提示可折叠');
    const zeroHostRoles = (await H.locator('.online-me .role-chip').evaluateAll(function (els) {
      return els.map(function (e) { return e.getAttribute('title'); });
    }));
    const zeroGuestRoles = (await G.locator('.online-me .role-chip').evaluateAll(function (els) {
      return els.map(function (e) { return e.getAttribute('title'); });
    }));
    check(zeroHostRoles.length === 2 && zeroGuestRoles.length === 2, '零号避难所 2 人局双方各持有 2 个身份标记');
    check(zeroHostRoles.every(function (r) { return zeroGuestRoles.indexOf(r) < 0; }), '零号避难所双方身份互不重复');
    const zeroAllRoles = zeroHostRoles.concat(zeroGuestRoles);
    check(['安全员', '医官', '技师', '记录员'].every(function (r) { return zeroAllRoles.indexOf(r) >= 0; }), '零号避难所身份并集覆盖四种身份');
    const hostIsRecorder = zeroHostRoles.indexOf('记录员') >= 0;
    const ZE = hostIsRecorder ? H : G;
    const ZF = hostIsRecorder ? G : H;
    const zeLabel = hostIsRecorder ? '房主' : '成员';
    const zfLabel = hostIsRecorder ? '成员' : '房主';
    const case2PageWithRole = function (title) {
      return zeroHostRoles.indexOf(title) >= 0 ? H : G;
    };
    const ZInspector = case2PageWithRole('安全员');
    const ZExpert = case2PageWithRole('技师');
    const ZForensic = case2PageWithRole('医官');
    await noOverflow(H, '零号避难所联机现场（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-zero-start.png') });

    /* ---------- 14. 零号避难所：共享道具、门禁与供氧恢复 ---------- */
    section('14. 零号避难所：共享道具、门禁与供氧恢复');
    // 顺序未解锁地点点击后只提示，不产生换场提议
    check(await H.locator('.loc-tab.is-room-locked[data-location="quarters"]').count() === 1, '联机初始生活舱显示顺序未解锁');
    check(await G.locator('.loc-tab.is-room-locked[data-location="quarters"]').count() === 1, '成员端同步显示生活舱顺序未解锁');
    await H.click('.loc-tab[data-location="quarters"]');
    await H.waitForFunction(function () {
      const t = document.getElementById('toast');
      return t && t.textContent.indexOf('生活舱') >= 0 && t.textContent.indexOf('解锁') >= 0;
    }, null, { timeout: 4000 });
    check(await H.locator('#modal-root [data-act="propose-move"]').count() === 0 && await H.locator('.proposal-bar').count() === 0, '顺序未解锁地点无法发起联机换场提议');
    await waitLocation(H, '中央控制室');
    await waitLocation(G, '中央控制室');

    // 锁定地点直接打开门禁面板，不产生换场提议
    await H.click('.loc-tab[data-location="abandoned"]');
    await H.waitForSelector('#modal-root .door-banner.locked', { timeout: 6000 });
    check(await H.locator('#modal-root .door-banner.locked').count() === 1, '点击锁定地点打开门禁面板而非换场弹层');
    check(await H.locator('#modal-root .door-step[data-door-step="fuse"].current').count() === 1, '门禁面板当前步骤为装入备用保险丝');
    check(await H.locator('#modal-root .door-step[data-door-step="fuse"] [data-act="door-use-item"][data-item="fuse"]').count() === 0, '未持有保险丝时不显示使用按钮');
    check(await H.locator('#modal-root [data-act="propose-move"]').count() === 0, '门禁锁定时无法发起前往提议');
    check(await H.locator('.proposal-bar').count() === 0, '门禁锁定拦截后没有换场提议条');
    await closeModal(H);

    // 共享道具拾取：短撬棍
    await H.click('.hotspot[data-hotspot="control-toolbox"]');
    await H.waitForSelector('#modal-root [data-act="do-search"]');
    await H.click('#modal-root [data-act="do-search"]');
    await waitItemState(H, 'crowbar', true);
    await waitItemState(G, 'crowbar', true);
    await waitClock(H, 127, 8000);
    await waitClock(G, 127, 8000);
    check((await itemBarCountText(H)) === '1 / 4', '房主道具栏显示已持有 1 / 4');
    check((await itemBarCountText(G)) === '1 / 4', '成员端同步显示已持有 1 / 4');
    await closeModal(H);
    await G.click('.item-slot[data-item="crowbar"]');
    await G.waitForSelector('#modal-root .item-detail-badge.owned');
    check((await G.locator('#modal-root .item-detail-badge.owned').innerText()).trim() === '已持有', '成员可查看共享获得的道具详情');
    await closeModal(G);

    // 控制室补搜 E04/E06 解锁生活舱
    await ZInspector.click('.hotspot[data-hotspot="control-airlock"]');
    await ZInspector.waitForSelector('#modal-root [data-act="do-search"]');
    await ZInspector.click('#modal-root [data-act="do-search"]');
    await ZInspector.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 124, 8000);
    await waitClock(G, 124, 8000);
    await closeModal(ZInspector);
    await ZExpert.click('.hotspot[data-hotspot="control-console"]');
    await ZExpert.waitForSelector('#modal-root [data-act="do-search"]');
    await ZExpert.click('#modal-root [data-act="do-search"]');
    await ZExpert.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 121, 8000);
    await waitClock(G, 121, 8000);
    await closeModal(ZExpert);
    await H.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="quarters"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    await G.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="quarters"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    check(true, '获得 E04/E06 后双端生活舱顺序解锁');

    // 换场：生活舱取保险丝并完成医疗舱前置
    await onlineMove(H, G, 'quarters', '生活舱', 118);
    await G.click('.hotspot[data-hotspot="quarters-powerbox"]');
    await G.waitForSelector('#modal-root [data-act="do-search"]');
    await G.click('#modal-root [data-act="do-search"]');
    await waitItemState(H, 'fuse', true);
    await waitItemState(G, 'fuse', true);
    await waitClock(H, 115, 8000);
    await waitClock(G, 115, 8000);
    check(await H.locator('.scene-tip.is-collapsed').count() === 1 && await H.locator('.scene-tip-body').isHidden(), '联机换场与同步后本端折叠状态保持');
    check(await G.locator('.scene-tip-body').isVisible(), '本端折叠状态不影响队友界面');
    await H.click('.scene-tip [data-act="toggle-scene-tip"]');
    check(await H.locator('.scene-tip-body').isVisible(), '联机中可手动展开现场提示');
    check((await itemBarCountText(H)) === '2 / 4', '拾取保险丝后双端道具栏为 2 / 4');
    await closeModal(G);

    await ZInspector.click('.hotspot[data-hotspot="quarters-he-locker"]');
    await ZInspector.waitForSelector('#modal-root [data-act="do-search"]');
    await ZInspector.click('#modal-root [data-act="do-search"]');
    await ZInspector.waitForSelector('#modal-root .ev-inline, #modal-root .hs-text', { timeout: 4000 });
    await waitClock(H, 112, 8000);
    await waitClock(G, 112, 8000);
    await closeModal(ZInspector);
    await H.click('.hotspot[data-hotspot="quarters-purifier"]');
    await H.waitForSelector('#modal-root [data-act="do-search"]');
    await H.click('#modal-root [data-act="do-search"]');
    await H.waitForSelector('#modal-root .ev-inline, #modal-root .hs-text', { timeout: 4000 });
    await waitClock(H, 109, 8000);
    await waitClock(G, 109, 8000);
    await closeModal(H);
    await H.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="medbay"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    await G.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="medbay"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    check(true, '搜完生活舱三处前置后双端医疗舱顺序解锁');

    // 换场：医疗舱获取 E10/E12
    await onlineMove(H, G, 'medbay', '医疗舱', 106);
    await ZForensic.click('.hotspot[data-hotspot="medbay-archive"]');
    await ZForensic.waitForSelector('#modal-root [data-act="do-search"]');
    await ZForensic.click('#modal-root [data-act="do-search"]');
    await ZForensic.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 103, 8000);
    await waitClock(G, 103, 8000);
    await closeModal(ZForensic);
    await H.click('.hotspot[data-hotspot="medbay-cabinet"]');
    await H.waitForSelector('#puzzleCode');
    await H.fill('#puzzleCode', '317');
    await H.click('.puzzle-form button[type="submit"]');
    await H.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 100, 8000);
    await waitClock(G, 100, 8000);
    await closeModal(H);
    await H.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="depot"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    await G.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="depot"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    check(true, '获得 E10/E12 后双端物资库顺序解锁');

    // 换场：物资库并发拾取门禁卡与阀轮手柄
    await onlineMove(H, G, 'depot', '物资库', 97);
    await H.click('.hotspot[data-hotspot="depot-belt"]');
    await H.waitForSelector('#modal-root [data-act="do-search"]');
    await G.click('.hotspot[data-hotspot="depot-parts"]');
    await G.waitForSelector('#modal-root [data-act="do-search"]');
    await Promise.all([
      H.click('#modal-root [data-act="do-search"]'),
      G.click('#modal-root [data-act="do-search"]')
    ]);
    await waitItemState(H, 'card-b2', true);
    await waitItemState(G, 'card-b2', true);
    await waitItemState(H, 'valve-handle', true);
    await waitItemState(G, 'valve-handle', true);
    await waitClock(H, 91, 8000);
    await waitClock(G, 91, 8000);
    check((await itemBarCountText(H)) === '4 / 4', '并发拾取后双端道具栏集齐 4 / 4');
    check((await itemBarCountText(G)) === '4 / 4', '成员端道具栏集齐 4 / 4');
    await closeModal(H);
    await closeModal(G);

    // 物资库补搜 E01/E02/E03 解锁废弃区顺序条件
    await ZForensic.click('.hotspot[data-hotspot="depot-body"]');
    await ZForensic.waitForSelector('#modal-root [data-act="do-search"]');
    await ZForensic.click('#modal-root [data-act="do-search"]');
    await ZForensic.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 88, 8000);
    await waitClock(G, 88, 8000);
    await closeModal(ZForensic);
    await ZInspector.click('.hotspot[data-hotspot="depot-door"]');
    await ZInspector.waitForSelector('#modal-root [data-act="do-search"]');
    await ZInspector.click('#modal-root [data-act="do-search"]');
    await ZInspector.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 85, 8000);
    await waitClock(G, 85, 8000);
    await closeModal(ZInspector);
    await ZExpert.click('.hotspot[data-hotspot="depot-hatch"]');
    await ZExpert.waitForSelector('#modal-root .requires-box.owned');
    await ZExpert.click('#modal-root [data-act="do-search"]');
    await ZExpert.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(H, 82, 8000);
    await waitClock(G, 82, 8000);
    await waitEvidenceCount(H, 7, 8000);
    await waitEvidenceCount(G, 7, 8000);
    await closeModal(ZExpert);
    await H.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="abandoned"]');
      return !!el && !el.classList.contains('is-room-locked');
    }, null, { timeout: 6000 });
    await G.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="abandoned"]');
      return !!el && !el.classList.contains('is-room-locked');
    }, null, { timeout: 6000 });
    check(true, '获得 E01/E02/E03 后双端废弃区顺序解锁');

    // 返回控制室，解锁 B2 门禁
    await onlineMove(H, G, 'control', '中央控制室', 82);
    await H.click('.loc-tab[data-location="abandoned"]');
    await H.waitForSelector('#modal-root .door-banner.locked', { timeout: 6000 });
    await G.click('.loc-tab[data-location="abandoned"]');
    await G.waitForSelector('#modal-root .door-banner.locked', { timeout: 6000 });
    check(await H.locator('#modal-root .door-step[data-door-step="fuse"] [data-act="door-use-item"][data-item="fuse"]').count() === 1, '持有保险丝后门禁面板显示使用按钮');
    await H.click('#modal-root .door-step[data-door-step="fuse"] [data-act="door-use-item"][data-item="fuse"]');
    await waitItemState(H, 'fuse', false);
    await waitItemState(G, 'fuse', false);
    await waitClock(H, 82, 6000);
    await waitClock(G, 82, 6000);
    await G.waitForSelector('#modal-root .door-step[data-door-step="fuse"].done', { timeout: 8000 });
    await G.waitForSelector('#modal-root .door-step[data-door-step="card"].current [data-act="door-use-item"][data-item="card-b2"]', { timeout: 8000 });
    check((await itemBarCountText(G)) === '3 / 4', '消耗保险丝后双端道具栏为 3 / 4');
    await G.click('#modal-root .door-step[data-door-step="card"] [data-act="door-use-item"][data-item="card-b2"]');
    await H.waitForSelector('#modal-root .door-step[data-door-step="card"].done', { timeout: 8000 });
    await H.waitForSelector('#modal-root form[data-form="door-code"]', { timeout: 8000 });
    await G.waitForSelector('#modal-root form[data-form="door-code"]', { timeout: 8000 });
    await waitItemState(H, 'card-b2', true);
    await waitItemState(G, 'card-b2', true);
    check((await itemBarCountText(H)) === '3 / 4', '刷卡不消耗门禁卡，道具栏保持 3 / 4');

    // 输错权限码：失败计数与耗时同步
    await G.fill('#modal-root input[name="code"]', '1234');
    await G.click('#modal-root form[data-form="door-code"] button[type="submit"]');
    await waitClock(H, 78, 8000);
    await waitClock(G, 78, 8000);
    await H.waitForFunction(function () {
      const el = document.querySelector('#modal-root .door-banner.locked small');
      return !!el && el.textContent.indexOf('已输错 1 次') >= 0;
    }, null, { timeout: 8000 });
    check(await H.locator('#modal-root .door-banner.locked').count() === 1, '输错权限码后门禁保持锁定并同步失败次数');
    check((await G.locator('#modal-root .form-error').innerText()).length > 0, '成员端显示权限码错误提示');

    // 输入正确权限码 0400 解锁
    await H.fill('#modal-root input[name="code"]', '0400');
    await H.click('#modal-root form[data-form="door-code"] button[type="submit"]');
    await H.waitForSelector('#modal-root .door-banner.open', { timeout: 8000 });
    await G.waitForSelector('#modal-root .door-banner.open', { timeout: 8000 });
    check((await H.locator('#modal-root .door-banner.open').innerText()).indexOf('门禁已解锁') >= 0, '正确权限码后房主端显示门禁已解锁');
    check((await G.locator('#modal-root .door-banner.open').innerText()).indexOf('门禁已解锁') >= 0, '门禁解锁状态同步到成员端');
    await waitClock(H, 78, 6000);
    await waitClock(G, 78, 6000);
    await closeModal(H);
    await closeModal(G);
    await H.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="abandoned"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    await G.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="abandoned"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    check(true, '门禁解锁后双端废弃区地点标签解除锁定');

    // 进入废弃区，搜查 E09
    await onlineMove(H, G, 'abandoned', '废弃区 B2', 75);
    await H.click('.hotspot[data-hotspot="abandoned-cryo"]');
    await H.waitForSelector('#modal-root [data-act="do-search"]');
    await H.click('#modal-root [data-act="do-search"]');
    await waitEvidenceCount(H, 8, 8000);
    await waitEvidenceCount(G, 8, 8000);
    await waitClock(H, 72, 8000);
    await waitClock(G, 72, 8000);
    check((await H.locator('#modal-root .ev-inline').innerText()).indexOf('休眠舱与清零协议') >= 0, '废弃区搜查获得 E09 证物');
    await closeModal(H);

    // 记录员专属话题：需 E09 + 记录员身份，问话结果双端同步
    await ZF.click('.bottom-nav [data-act="open-interrogation"]');
    await ZF.waitForSelector('#modal-root .suspect-chip');
    await ZF.click('#modal-root .suspect-chip[data-suspect="zhou"]');
    await ZF.waitForSelector('#modal-root [data-question-item="zhou-zero"]');
    const zfZeroClass = await ZF.locator('#modal-root [data-question-item="zhou-zero"]').getAttribute('class');
    check(zfZeroClass.indexOf('role-locked') >= 0, zfLabel + '（无记录员身份）看到零号计划话题被身份锁定');
    check(await ZF.locator('#modal-root [data-question-item="zhou-zero"] [data-act="ask-question"]').count() === 0, '身份不符时不显示询问按钮');
    check((await ZF.locator('#modal-root [data-question-item="zhou-zero"]').innerText()).indexOf('记录员') >= 0, '身份锁定提示说明需要记录员');
    await closeModal(ZF);

    await ZE.click('.bottom-nav [data-act="open-interrogation"]');
    await ZE.waitForSelector('#modal-root .suspect-chip');
    await ZE.click('#modal-root .suspect-chip[data-suspect="zhou"]');
    await ZE.waitForSelector('#modal-root [data-question-item="zhou-zero"].available');
    check(await ZE.locator('#modal-root [data-question-item="zhou-zero"] [data-act="ask-question"]').count() === 1, zeLabel + '（记录员）在获得 E09 后可询问专属话题');
    await ZE.click('#modal-root [data-question-item="zhou-zero"] [data-act="ask-question"]');
    await ZE.waitForSelector('#modal-root [data-question-item="zhou-zero"].asked', { timeout: 8000 });
    await waitClock(H, 70, 8000);
    await waitClock(G, 70, 8000);
    await closeModal(ZE);
    await ZF.click('.bottom-nav [data-act="open-interrogation"]');
    await ZF.waitForSelector('#modal-root .suspect-chip');
    await ZF.click('#modal-root .suspect-chip[data-suspect="zhou"]');
    await ZF.waitForSelector('#modal-root [data-question-item="zhou-zero"].asked', { timeout: 8000 });
    check(await ZF.locator('#modal-root [data-question-item="zhou-zero"] [data-act="ask-question"]').count() === 0, '问话记录同步后成员端不再显示询问按钮');
    check((await ZF.locator('#modal-root [data-question-item="zhou-zero"]').innerText()).indexOf('清零协议') >= 0, '成员端可查看已询问的专属话题内容');
    await closeModal(ZF);

    // 技师专属总阀：恢复供氧标记同步
    await ZF.click('.hotspot[data-hotspot="abandoned-valve"]');
    await ZF.waitForSelector('#modal-root .role-required.blocked');
    check(await ZF.locator('#modal-root .role-required.blocked').count() === 1, zfLabel + '无法搜查技师专属总阀热点');
    check(await ZF.locator('#modal-root .requires-box.owned').count() === 1, '共享阀轮手柄使双方都看到已持有道具');
    check(await ZF.locator('#modal-root [data-act="do-search"]').count() === 0, '无技师身份时不显示总阀搜查按钮');
    await closeModal(ZF);

    await ZE.click('.hotspot[data-hotspot="abandoned-valve"]');
    await ZE.waitForSelector('#modal-root .role-required:not(.blocked)');
    check(await ZE.locator('#modal-root [data-act="do-search"]').count() === 1, zeLabel + '（技师）可搜查总阀');
    await ZE.click('#modal-root [data-act="do-search"]');
    await waitOxygenRestored(H, 10000);
    await waitOxygenRestored(G, 10000);
    await waitEvidenceCount(H, 9, 8000);
    await waitEvidenceCount(G, 9, 8000);
    check((await H.locator('.pill-clock.pill-oxygen.is-restored b').innerText()).trim() === '已恢复', '关闭总阀后双端供氧状态同步为已恢复');
    check((await G.locator('.pill-clock.pill-oxygen.is-restored b').innerText()).trim() === '已恢复', '成员端供氧状态同步为已恢复');
    check((await ZE.locator('#modal-root .ev-inline').innerText()).indexOf('总阀延时拉索') >= 0, '搜索总阀获得 E11 证物');
    await waitItemState(H, 'valve-handle', true);
    await waitItemState(G, 'valve-handle', true);
    check((await itemBarCountText(H)) === '3 / 4', '使用阀轮手柄后道具不被消耗');
    check(await H.evaluate(function () {
      const el = document.querySelector('[data-timeout-layer]');
      return !!el && el.hidden === true;
    }), '恢复供氧后房主端不显示超时失败层');
    check(await G.evaluate(function () {
      const el = document.querySelector('[data-timeout-layer]');
      return !!el && el.hidden === true;
    }), '恢复供氧后成员端不显示超时失败层');
    await closeModal(ZE);
    await sleep(200);
    await H.screenshot({ path: path.join(SHOTS, 'online-zero-restored.png') });

    await G.setViewportSize({ width: 320, height: 720 });
    await sleep(120);
    await noOverflow(G, '零号避难所联机现场（320px）');
    await G.setViewportSize({ width: 390, height: 844 });

    /* ---------- 15. 延迟推送不覆盖快速连续移动 ---------- */
    section('15. 延迟推送不覆盖快速连续移动');
    const S = invitee.page;
    await S.goto(base, { waitUntil: 'domcontentloaded' });
    await S.waitForSelector('.cases-page', { timeout: 6000 });
    await S.click('.case-card[data-case="rainy-study"]');
    await S.waitForSelector('.online-landing [data-act="online-open-entry"]', { timeout: 6000 });
    await S.click('[data-act="online-open-entry"]');
    await S.waitForSelector('.online-entry', { timeout: 6000 });
    await S.fill('#onlineCreateName', '丙');
    await S.click('form[data-form="online-create"] button[type="submit"]');
    await S.waitForSelector('.room-code', { timeout: 6000 });
    const code3 = (await S.locator('.room-code').textContent()).trim();
    await S.click('[data-act="online-start"]');
    await S.waitForSelector('.online-strip', { timeout: 6000 });
    await waitLocation(S, '书房', 6000);

    // 书房前置：解锁二楼走廊
    await S.click('.hotspot[data-hotspot="study-body"]');
    await S.waitForSelector('#modal-root [data-act="do-search"]');
    await S.click('#modal-root [data-act="do-search"]');
    await S.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(S, 3, 6000);
    await closeModal(S);
    await S.click('.hotspot[data-hotspot="study-door"]');
    await S.waitForSelector('#modal-root [data-act="do-search"]');
    await S.click('#modal-root [data-act="do-search"]');
    await S.waitForSelector('#modal-root .ev-inline', { timeout: 4000 });
    await waitClock(S, 6, 6000);
    await closeModal(S);
    await S.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="corridor"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    await S.click('.loc-tab[data-location="corridor"]');
    await S.waitForSelector('#modal-root [data-act="propose-move"]');
    await S.click('#modal-root [data-act="propose-move"]');
    await waitLocation(S, '二楼走廊', 6000);
    await waitClock(S, 9, 6000);
    await S.waitForFunction(function () { return !document.querySelector('.scene-transition'); }, null, { timeout: 4000 });

    // 走廊前置：解锁客厅
    const corridorSpots = ['corridor-photo', 'corridor-rack', 'corridor-carpet'];
    for (let ci = 0; ci < corridorSpots.length; ci++) {
      await S.click('.hotspot[data-hotspot="' + corridorSpots[ci] + '"]');
      await S.waitForSelector('#modal-root [data-act="do-search"]');
      await S.click('#modal-root [data-act="do-search"]');
      await S.waitForFunction(function () { return !document.querySelector('.sheet [data-act="do-search"]'); }, null, { timeout: 4000 });
      await waitClock(S, 12 + ci * 3, 6000);
      await closeModal(S);
    }
    await S.waitForFunction(function () {
      const el = document.querySelector('.loc-tab[data-location="parlor"]');
      return !!el && !el.classList.contains('is-locked');
    }, null, { timeout: 6000 });
    for (let i = 0; i < 80; i++) {
      const st = fake.rooms[code3] && fake.rooms[code3].state;
      if (st && st.location === 'corridor' && st.searched && Object.keys(st.searched).length >= 5) break;
      await sleep(50);
    }
    const staleRow = clone(fake.rooms[code3]);

    let gateSeenResolve;
    const gateSeen = new Promise(function (resolve) { gateSeenResolve = resolve; });
    let gateRelease;
    const gate = new Promise(function (resolve) { gateRelease = resolve; });
    let gateArmed = true;
    fake.setUpdateDelay(function (args) {
      const st = args && args[1];
      if (gateArmed && st && st.location === 'parlor' && st.online && st.online.moveSeq === 2) {
        gateArmed = false;
        gateSeenResolve();
        return gate;
      }
      return null;
    });

    await S.evaluate(function () {
      window.__locSeen = [];
      const read = function () {
        const el = document.querySelector('.loc-tab.active .loc-tab-name');
        const v = el ? el.textContent.trim() : '';
        if (v && window.__locSeen[window.__locSeen.length - 1] !== v) window.__locSeen.push(v);
      };
      new MutationObserver(read).observe(document.getElementById('app'), {
        subtree: true, childList: true, attributes: true, characterData: true
      });
      read();
    });
    await S.click('.loc-tab[data-location="parlor"]');
    await S.waitForSelector('#modal-root [data-act="propose-move"]');
    await S.click('#modal-root [data-act="propose-move"]');
    await waitLocation(S, '客厅', 6000);
    await Promise.race([
      gateSeen,
      sleep(3000).then(function () { throw new Error('gated updateState not reached'); })
    ]);
    check(await S.evaluate(function () {
      const el = document.querySelector('.scene-transition');
      return !el || getComputedStyle(el).pointerEvents === 'none';
    }), '换场过渡层不拦截点击');

    await S.evaluate(function (payload) {
      if (typeof window.__fakeDeliver === 'function') window.__fakeDeliver(payload.code, payload.row);
    }, { code: code3, row: staleRow });
    await sleep(350);
    await waitLocation(S, '客厅', 1000);
    gateRelease();
    await sleep(900);
    fake.setUpdateDelay(null);
    await waitLocation(S, '客厅', 4000);
    const seenLocs = await S.evaluate(function () { return window.__locSeen || []; });
    check(seenLocs[seenLocs.length - 1] === '客厅' && seenLocs.lastIndexOf('二楼走廊') <= 0,
      '旧推送晚到后界面不回退到上一场景（实际：' + seenLocs.join('>') + '）');
    let serverLoc = '';
    for (let i = 0; i < 80; i++) {
      serverLoc = fake.rooms[code3] && fake.rooms[code3].state ? fake.rooms[code3].state.location : '';
      if (serverLoc === 'parlor') break;
      await sleep(50);
    }
    check(serverLoc === 'parlor', '延迟推送后服务端最终地点为客厅（实际：' + serverLoc + '）');

    /* ---------- 16. 绣春刀：联机走门、顺序解锁、动态热点与密信 ---------- */
    section('16. 绣春刀：联机走门、顺序解锁、动态热点与密信');
    c3host = await openPlayer(browser, fake, 'c3host', base);
    c3guest = await openPlayer(browser, fake, 'c3guest', base);
    const CH = c3host.page;
    const CG = c3guest.page;
    await CH.waitForSelector('.cases-page', { timeout: 6000 });
    await CG.waitForSelector('.cases-page', { timeout: 6000 });
    check(await CH.locator('.case-card').count() === 3, '绣春刀联机入口展示三卷案卷');
    check((await CH.locator('.case-card[data-case="xiuchun-dao"] .case-card-title').innerText()).indexOf('绣春刀') >= 0, '联机案卷选择页展示绣春刀标题');
    await noOverflow(CH, '绣春刀联机案卷选择页（390px）');
    await CH.screenshot({ path: path.join(SHOTS, 'online-case3-cases.png') });
    await CH.click('.case-card[data-case="xiuchun-dao"]');
    await CG.click('.case-card[data-case="xiuchun-dao"]');
    await CH.waitForSelector('.online-landing [data-act="online-open-entry"]', { timeout: 6000 });
    await CG.waitForSelector('.online-landing [data-act="online-open-entry"]', { timeout: 6000 });
    check(CH.url().indexOf('case=xiuchun-dao') >= 0, '选定绣春刀后联机首页 URL 带上 case=xiuchun-dao');
    check((await CH.locator('.landing-title').innerText()).trim() === '绣春刀', '绣春刀联机首页标题正确');
    check(await CH.locator('.online-landing [data-act="toggle-music"]').count() === 1, '绣春刀联机大厅显示音乐开关按钮');
    await CH.waitForFunction(function () {
      const a = document.getElementById('case-bgm');
      return a && a.paused === false;
    }, null, { timeout: 4000 }).catch(function () {});
    const c3BgmState = await CH.evaluate(function () {
      const a = document.getElementById('case-bgm');
      return a ? { loop: a.loop, src: decodeURI(a.src || ''), paused: a.paused } : null;
    });
    check(!!c3BgmState && c3BgmState.loop === true, '绣春刀联机大厅自动创建循环背景音乐');
    check(!!c3BgmState && c3BgmState.src.indexOf('assets/case-003/XiuChunDao.m4a') >= 0, '绣春刀联机大厅加载对应 BGM');
    check(!!c3BgmState && c3BgmState.paused === false, '绣春刀联机大厅自动播放背景音乐');
    check(await CH.locator('.landing-roles .landing-role').count() === 4, '绣春刀联机首页展示 4 种身份');
    check((await CH.locator('.meta-chip').allInnerTexts()).join('|').indexOf('1~4 人联机') >= 0, '绣春刀联机首页展示联机人数标签');
    await CH.click('[data-act="online-open-entry"]');
    await CG.click('[data-act="online-open-entry"]');
    await CH.waitForSelector('.online-entry', { timeout: 6000 });
    await CG.waitForSelector('.online-entry', { timeout: 6000 });
    await CH.fill('#onlineCreateName', '甲');
    await CH.click('form[data-form="online-create"] button[type="submit"]');
    await CH.waitForSelector('.room-code', { timeout: 6000 });
    const codeX = (await CH.locator('.room-code').textContent()).trim();
    const inviteLinkX = await CH.locator('.invite-input').inputValue();
    check(inviteLinkX.indexOf('case=xiuchun-dao') >= 0, '绣春刀邀请链接包含 case=xiuchun-dao');
    await CG.goto(inviteLinkX, { waitUntil: 'domcontentloaded' });
    await CG.waitForSelector('.online-entry', { timeout: 6000 });
    check(await CG.locator('.cases-page').count() === 0, '绣春刀分享链接跳过案卷选择页');
    await CG.fill('#onlineJoinName', '乙');
    await CG.click('form[data-form="online-join"] button[type="submit"]');
    await CG.waitForSelector('.room-code', { timeout: 6000 });
    await CH.waitForFunction(function () {
      return document.querySelectorAll('.seat-card:not(.empty)').length === 2;
    }, null, { timeout: 6000 });
    await CH.click('[data-act="online-start"]');
    await CH.waitForSelector('.online-strip', { timeout: 6000 });
    await CG.waitForSelector('.online-strip', { timeout: 6000 });
    await waitLocation(CH, '前院', 6000);
    await waitLocation(CG, '前院', 6000);

    check(await CH.locator('.loc-tabs').count() === 0 && await CG.locator('.loc-tabs').count() === 0, '绣春刀联机现场双端均不展示地点标签栏');
    check(await CH.locator('.bottom-nav [data-act="open-interrogation"]').count() === 0, '绣春刀联机底部导航不显示问话');
    check(await CH.locator('.bottom-nav [data-act="open-letters"]').count() === 1, '绣春刀联机底部导航显示密信入口');
    check(await CH.locator('.portal-spot[data-portal="gate-to-hall"]').count() === 1 && await CG.locator('.portal-spot[data-portal="gate-to-hall"]').count() === 1, '绣春刀联机前院双端显示正门传送点');
    check(await CH.locator('.portal-spot.is-locked[data-portal="gate-to-hall"]').count() === 1, '未解锁前正门显示锁定态');
    check(await CH.locator('.hotspot[data-hotspot="gate-well-bundle"]').count() === 0, '绣春刀联机前院初始不渲染隐藏热点');

    for (const pg of [CH, CG]) {
      check(await pg.locator('.letter-dot:not([hidden])').count() === 1, '绣春刀联机开局显示 1 封未读密信红点');
      await pg.click('.bottom-nav [data-act="open-letters"]');
      await pg.waitForSelector('.letter-card');
      check(await pg.locator('.letter-card').count() === 1, '绣春刀联机开局密信仅第一封调查密令');
      await closeModal(pg);
      check(await pg.locator('.letter-dot:not([hidden])').count() === 0, '查看密信后小红点消失');
    }

    await CH.click('.portal-spot[data-portal="gate-to-hall"]');
    await CH.waitForSelector('.door-sheet');
    check((await CH.locator('.door-sheet').innerText()).indexOf('7395') < 0, '绣春刀联机门禁面板不直接显示密码');
    await closeModal(CH);

    const c3HostRoles = await CH.locator('.online-me .role-chip').evaluateAll(function (els) {
      return els.map(function (e) { return e.getAttribute('title'); });
    });
    const c3GuestRoles = await CG.locator('.online-me .role-chip').evaluateAll(function (els) {
      return els.map(function (e) { return e.getAttribute('title'); });
    });
    function c3PageForRole(roleId) {
      const role = CD3.roles.filter(function (r) { return r.id === roleId; })[0];
      const rn = role ? role.name : '';
      return c3HostRoles.indexOf(rn) >= 0 ? CH : CG;
    }
    async function c3SearchOnline(hid) {
      const entry = CD3.locations.map(function (l) {
        return (l.hotspots || []).filter(function (h) { return h.id === hid; })[0];
      }).filter(Boolean)[0];
      const pg = entry && entry.role ? c3PageForRole(entry.role) : CH;
      await pg.click('.hotspot[data-hotspot="' + hid + '"]');
      await pg.waitForSelector('.sheet [data-act="do-search"]');
      await pg.click('.sheet [data-act="do-search"]');
      await pg.waitForSelector('.ev-inline', { timeout: 4000 });
      await closeModal(pg);
      await sleep(220);
    }
    async function c3DoorMove(portalId, code, targetId, targetName) {
      await CH.click('.portal-spot[data-portal="' + portalId + '"]');
      await CH.waitForSelector('#doorCode', { timeout: 6000 });
      await CH.fill('#doorCode', code);
      await CH.click('.door-code-form button[type="submit"]');
      await CH.waitForSelector('.door-banner.open', { timeout: 6000 });
      await CH.click('.door-sheet [data-act="move"][data-location="' + targetId + '"]');
      await CH.waitForSelector('#modal-root [data-act="propose-move"]', { timeout: 6000 });
      await CH.click('#modal-root [data-act="propose-move"]');
      await CG.waitForSelector('.proposal-bar [data-act="confirm-move"]', { timeout: 6000 });
      await CG.click('.proposal-bar [data-act="confirm-move"]');
      await waitLocation(CH, targetName, 8000);
      await waitLocation(CG, targetName, 8000);
      await CH.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
      await CG.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
      await CH.waitForFunction(function () { return !document.querySelector('.scene-transition'); }, null, { timeout: 4000 });
      await CG.waitForFunction(function () { return !document.querySelector('.scene-transition'); }, null, { timeout: 4000 });
    }

    await c3SearchOnline('gate-east-lantern');
    await c3SearchOnline('gate-south-well');
    await c3SearchOnline('gate-west-rack');
    await c3SearchOnline('gate-north-screen');
    await waitClock(CH, 8, 8000);
    await waitClock(CG, 8, 8000);
    await waitEvidenceCount(CH, 4, 8000);
    await waitEvidenceCount(CG, 4, 8000);

    await c3DoorMove('gate-to-hall', '7395', 'hall', '万剑厅');
    await waitClock(CH, 10, 8000);
    await waitClock(CG, 10, 8000);
    check(await CH.locator('.loc-tabs').count() === 0 && await CG.locator('.loc-tabs').count() === 0, '走门进入万剑厅后双端仍无地点标签栏');
    check(await CH.locator('.portal-spot[data-portal="hall-to-library"]').count() === 1 && await CH.locator('.portal-spot.is-locked[data-portal="hall-to-library"]').count() === 1, '万剑厅通往藏书阁的门初始锁定');
    check(await CH.locator('.hotspot[data-hotspot="hall-compartment"]').count() === 0 && await CG.locator('.hotspot[data-hotspot="hall-compartment"]').count() === 0, '万剑厅暗格初始隐藏');
    check(await CH.locator('.letter-dot:not([hidden])').count() === 1 && await CG.locator('.letter-dot:not([hidden])').count() === 1, '打开正门后双端推送新密信红点');
    await CH.click('.bottom-nav [data-act="open-letters"]');
    await CH.waitForSelector('.letter-card');
    check(await CH.locator('.letter-card').count() === 2, '开门后联机密信累计 2 封');
    check((await CH.locator('.letter-card.is-new').innerText()).indexOf('万剑厅') >= 0, '第二封密信提示万剑厅');
    await closeModal(CH);
    await CH.click('.bottom-nav [data-act="open-letters"]');
    await CH.waitForSelector('.letter-card');
    await closeModal(CH);

    await c3DoorMove('hall-to-library', '3975', 'library', '藏书阁');
    await c3SearchOnline('library-shelf');
    await waitClock(CH, 14, 8000);
    await waitClock(CG, 14, 8000);
    check(await CH.locator('.hotspot[data-hotspot="library-cache"]').count() === 0, '藏书阁暗格在取得玉鱼符前隐藏');
    check((await CH.locator('.letter-dot').textContent()).trim() === '2', '解锁藏书阁并调查书架后推送 2 封未读密信');

    // 返回老房间：联机状态派生出的新热点必须在双端出现
    await CH.click('.portal-spot[data-portal="library-to-hall"]');
    await CH.waitForSelector('#modal-root [data-act="propose-move"]', { timeout: 6000 });
    await CH.click('#modal-root [data-act="propose-move"]');
    await CG.waitForSelector('.proposal-bar [data-act="confirm-move"]', { timeout: 6000 });
    await CG.click('.proposal-bar [data-act="confirm-move"]');
    await waitLocation(CH, '万剑厅', 8000);
    await waitLocation(CG, '万剑厅', 8000);
    await CH.waitForSelector('.hotspot[data-hotspot="hall-compartment"]', { timeout: 8000 });
    await CG.waitForSelector('.hotspot[data-hotspot="hall-compartment"]', { timeout: 8000 });
    check(await CH.locator('.hotspot[data-hotspot="hall-compartment"]').count() === 1 && await CG.locator('.hotspot[data-hotspot="hall-compartment"]').count() === 1, '调查书架后双端旧房间出现新暗格');
    check(await CH.locator('.loc-tabs').count() === 0, '返回万剑厅仍无地点标签栏');
    await waitClock(CH, 14, 8000);
    await waitClock(CG, 14, 8000);
    await CH.click('.bottom-nav [data-act="open-letters"]');
    await CH.waitForSelector('.letter-card');
    check(await CH.locator('.letter-card').count() === 4, '解锁书阁与书架后密信累计 4 封');
    check((await CH.locator('.letter-card').first().innerText()).indexOf('夹层') >= 0, '最新密信给出回厅暗格指引');
    await closeModal(CH);

    await CH.setViewportSize({ width: 320, height: 720 });
    await sleep(120);
    await noOverflow(CH, '绣春刀联机现场（320px）');
    await CH.setViewportSize({ width: 390, height: 844 });
    await CH.screenshot({ path: path.join(SHOTS, 'online-case3-hall.png') });

    let c3State = null;
    for (let i = 0; i < 80; i++) {
      c3State = fake.rooms[codeX] && fake.rooms[codeX].state;
      if (c3State && c3State.location === 'hall' && c3State.searched && c3State.searched['library-shelf']) break;
      await sleep(50);
    }
    check(!!c3State && c3State.location === 'hall', '服务端共享状态记录绣春刀返回万剑厅');
    check(!!c3State && c3State.doors && !!c3State.doors['hall-door'].open && !!c3State.doors['library-door'].open, '服务端共享状态保留两道门禁开启记录');
    check(!!c3State && !Object.prototype.hasOwnProperty.call(c3State, 'letters'), '密信可见性不依赖额外共享字段');

    /* ---------- 17. 页面问题检查 ---------- */
    section('17. 页面错误与资源检查');
    check(host.problems.length === 0, '房主页面无 pageerror/console.error/HTTP≥400：' + host.problems.join('; '));
    check(guest.problems.length === 0, '成员页面无 pageerror/console.error/HTTP≥400：' + guest.problems.join('; '));
    check(!invitee || invitee.problems.length === 0, '分享链接页面无 pageerror/console.error/HTTP≥400：' + (invitee ? invitee.problems.join('; ') : ''));
    check(c3host && c3host.problems.length === 0, '绣春刀房主页面无 pageerror/console.error/HTTP≥400：' + (c3host ? c3host.problems.join('; ') : ''));
    check(c3guest && c3guest.problems.length === 0, '绣春刀成员页面无 pageerror/console.error/HTTP≥400：' + (c3guest ? c3guest.problems.join('; ') : ''));
  } finally {
    if (host && host.context) await host.context.close().catch(function () {});
    if (guest && guest.context) await guest.context.close().catch(function () {});
    if (invitee && invitee.context) await invitee.context.close().catch(function () {});
    if (c3host && c3host.context) await c3host.context.close().catch(function () {});
    if (c3guest && c3guest.context) await c3guest.context.close().catch(function () {});
    await browser.close().catch(function () {});
    server.close();
  }

  console.log('\n' + '='.repeat(48));
  if (failures.length) {
    console.log('联机 E2E 失败：' + checks + ' 项断言，' + failures.length + ' 项失败');
    failures.forEach(function (f) { console.log('  - ' + f); });
    process.exit(1);
  } else {
    console.log('联机 E2E 通过：' + checks + ' 项断言，0 失败。截图目录 co-detectives/shots');
  }
}

main().catch(function (e) {
  console.error(e);
  process.exit(1);
});
