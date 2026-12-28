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

    const latency = method === 'updateState' ? 18 : (method === 'getRoom' ? 6 : 8);
    await sleep(latency);

    const a = args || [];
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
    handle: handle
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
  await context.exposeBinding('__fakeCall', async function (source, method, args) {
    return await server.handle(method, args, tag);
  });
  const page = await context.newPage();
  server.registerClient(page, tag);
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

/* ---------- 主流程 ---------- */

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/co-detectives/index_ol.html';

  const browser = await chromium.launch({ headless: true });
  const fake = createFakeServer();
  let host, guest;

  try {
    host = await openPlayer(browser, fake, 'host', base);
    guest = await openPlayer(browser, fake, 'guest', base);
    const H = host.page;
    const G = guest.page;

    /* ---------- 1. 联机首页 / 房间设置页 ---------- */
    section('1. 联机首页与房间设置页');
    await H.waitForSelector('[data-act="online-open-entry"]', { timeout: 6000 });
    await G.waitForSelector('[data-act="online-open-entry"]', { timeout: 6000 });
    check(await H.locator('form[data-form="online-create"]').count() === 0, '联机首页不再内嵌创建房间表单');
    check(await H.locator('form[data-form="online-join"]').count() === 0, '联机首页不再内嵌加入房间表单');
    check(await H.locator('.online-entry').count() === 0, '联机首页不展示房间操作区');
    check((await H.locator('.landing-credit').textContent()) === '@imStar100', '联机首页底部展示 @imStar100 落款');
    check(await H.locator('.landing-roles .landing-role').count() === 4, '联机首页展示 4 种身份');
    check(await G.locator('.meta-chip').count() >= 3, '联机首页展示人数/时长等标签');
    await noOverflow(H, '联机首页（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-landing.png') });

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
    check((await H.locator('.invite-input').inputValue()).indexOf('room=' + code) >= 0, '邀请链接包含房间号');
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
    await noOverflow(H, '等待室（390px）');
    await H.screenshot({ path: path.join(SHOTS, 'online-waiting.png') });

    /* ---------- 3. 开局同步 ---------- */
    section('3. 房主开局，双端同步进入现场');
    await H.click('[data-act="online-start"]');
    await H.waitForSelector('.online-strip', { timeout: 6000 });
    await G.waitForSelector('.online-strip', { timeout: 6000 });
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
    await H.click('.loc-tab[data-location="parlor"]');
    await H.waitForSelector('#modal-root [data-act="propose-move"]');
    check((await H.locator('#modal-root .proposal-lead').innerText()).indexOf('客厅') >= 0, '前往弹层说明目的地与全员确认规则');
    await H.click('#modal-root [data-act="propose-move"]');
    await H.waitForSelector('.proposal-bar', { timeout: 4000 });
    await G.waitForSelector('.proposal-bar', { timeout: 6000 });
    const gBarText = await G.locator('.proposal-bar').innerText();
    check(gBarText.indexOf('甲') >= 0 && gBarText.indexOf('客厅') >= 0, '成员端看到房主前往客厅的提议');
    check(gBarText.indexOf('1/2') >= 0, '提议显示已确认 1/2');
    await waitLocation(H, '书房');
    await waitLocation(G, '书房');
    await waitClock(H, 6);
    await waitClock(G, 6);
    check(await G.locator('.proposal-actions [data-act="confirm-move"]').count() === 1, '成员端提供确认前往按钮');
    check(await H.locator('.proposal-actions [data-act="cancel-move"]').count() === 1, '提议者端提供撤销按钮');

    await H.click('.proposal-actions [data-act="cancel-move"]');
    await H.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
    await G.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 6000 });
    await sleep(260);
    await waitLocation(H, '书房');
    await waitLocation(G, '书房');
    await waitClock(H, 6);
    await waitClock(G, 6);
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
    await waitClock(H, 6);
    await waitClock(G, 6);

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
    await waitClock(H, 9, 6000);
    await waitClock(G, 9, 6000);
    await H.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
    await G.waitForFunction(function () { return !document.querySelector('.proposal-bar'); }, null, { timeout: 4000 });
    check((await H.locator('.pill-clock b').textContent()).trim() === '9', '换场后双端时钟为 9（首次前往 +3）');
    check((await G.locator('.pill-clock b').textContent()).trim() === '9', '成员端换场时钟为 9');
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
    await waitClock(H, 12, 6000);
    await waitClock(G, 12, 6000);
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
    await waitClock(G, 12, 6000);
    await waitEvidenceCount(G, 2, 6000);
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

    /* ---------- 13. 页面问题检查 ---------- */
    section('13. 页面错误与资源检查');
    check(host.problems.length === 0, '房主页面无 pageerror/console.error/HTTP≥400：' + host.problems.join('; '));
    check(guest.problems.length === 0, '成员页面无 pageerror/console.error/HTTP≥400：' + guest.problems.join('; '));
  } finally {
    if (host && host.context) await host.context.close().catch(function () {});
    if (guest && guest.context) await guest.context.close().catch(function () {});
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
