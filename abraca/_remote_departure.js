/* 本地联机验证：对局中玩家退出 → 房主端仅可解散；其余成员收到等待解散提示 */
const { chromium } = require('playwright');
const http = require('http'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };

const NET_STUB = `
const NET_CONFIG = { SUPABASE_URL: '', SUPABASE_ANON: '', ROOM_PREFIX: 'abraca-', MAX_PLAYERS: 5 };
function _api(p, body) {
  return fetch(p, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}).then(r => r.json());
}
async function netCreateRoom(n) { const r = await _api('/api/create', { name: n }); return r.id; }
async function netJoinRoom(c, n) { const r = await _api('/api/join', { code: c, name: n }); if (r.error) throw new Error(r.error); return r; }
async function netUpdateGameState(c, st, status) { await _api('/api/state', { code: c, state: st, status: status }); }
async function netLeaveRoom(c, seat) { await _api('/api/leave', { code: c, seat: seat }); }
async function netGetRoom(c) { const r = await _api('/api/room?code=' + encodeURIComponent(c)); if (r.error) throw new Error(r.error); return r; }
function netSubscribeRoom(c, onChange) {
  let last = '', stopped = false;
  (async function tick() {
    if (stopped) return;
    try { const r = await _api('/api/room?code=' + encodeURIComponent(c)); if (!r.error && r.ts !== last) { last = r.ts; onChange(r); } } catch (e) {}
    if (!stopped) setTimeout(tick, 120);
  })();
  return () => { stopped = true; };
}
`;

const rooms = {};
function roomOf(code) { return rooms[code]; }
function bump(room) { room.ts = (room.ts || 0) + 1; }

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p.startsWith('/api/')) {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      let j = {};
      try { j = body ? JSON.parse(body) : {}; } catch (e) {}
      res.setHeader('Content-Type', 'application/json');
      if (p === '/api/create') {
        let code;
        do { code = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms[code]);
        rooms[code] = { seats: [{ name: j.name, seatIndex: 0 }], status: 'waiting', state: null, ts: 1 };
        return res.end(JSON.stringify({ id: code }));
      }
      if (p === '/api/join') {
        const r = roomOf(j.code);
        if (!r) return res.end(JSON.stringify({ error: '房间不存在' }));
        if (r.status === 'playing') return res.end(JSON.stringify({ error: '游戏已开始' }));
        const seatIndex = r.seats.length;
        r.seats.push({ name: j.name, seatIndex });
        bump(r);
        return res.end(JSON.stringify({ seatIndex, room: { seats: r.seats, status: r.status } }));
      }
      if (p === '/api/state') {
        const r = roomOf(j.code); if (!r) return res.end(JSON.stringify({ error: 'no room' }));
        r.state = j.state; if (j.status) r.status = j.status; bump(r);
        return res.end('{"ok":1}');
      }
      if (p === '/api/leave') {
        const r = roomOf(j.code); if (!r) return res.end('{"ok":1}');
        r.seats = r.seats.filter(s => s.seatIndex !== j.seat); bump(r);
        return res.end('{"ok":1}');
      }
      if (p === '/api/room') {
        const r = roomOf(u.searchParams.get('code'));
        if (!r) return res.end(JSON.stringify({ error: 'no room' }));
        return res.end(JSON.stringify({ seats: r.seats, status: r.status, state: r.state, ts: r.ts }));
      }
      return res.end('{}');
    });
    return;
  }
  if (p === '/abraca/net.js') { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); return res.end(NET_STUB); }
  if (p === '/abraca/supabase.min.js') { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); return res.end(''); }
  let f = path.normalize(path.join(ROOT, p === '/' ? '/index.html' : p));
  if (!f.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream');
    res.end(b);
  });
});

server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/abraca/index.html';
  const browser = await chromium.launch();
  const errs = [];
  const dialogs = { A: [], C: [] };

  async function openPage(key, promptAnswer) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    page.on('pageerror', e => errs.push(key + ' pageerror: ' + e.message));
    page.on('dialog', d => { dialogs[key].push(d.message()); d.accept(promptAnswer || undefined); });
    await page.goto(base);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('init-loading-overlay')).display === 'none');
    return page;
  }

  async function join(page, code, name) {
    await page.evaluate(() => window.showOnlineLobby());
    await page.fill('#joinCode', code);
    await page.fill('#joinName', name);
    await page.click('.lobby-btn.sec');
    await page.waitForSelector('.lobby-sub');
  }

  const A = await openPage('A', '房主A');
  const B = await openPage('B');
  const C = await openPage('C');

  await A.evaluate(() => window.showOnlineLobby());
  await A.evaluate(() => window.onCreateRoom());
  await A.waitForSelector('.room-code');
  const code = (await A.textContent('.room-code')).trim();
  await join(B, code, '玩家B');
  await join(C, code, '玩家C');
  await A.waitForTimeout(300);

  await A.evaluate(() => window.startOnlineGame());
  await A.waitForFunction(() => document.querySelectorAll('#stage .seat').length === 3, null, { timeout: 5000 });
  await C.waitForFunction(() => document.querySelectorAll('#stage .seat').length === 3, null, { timeout: 5000 });
  console.log('开局 ok，房间', code);

  /* B 退出房间（成员主动离开） */
  await B.evaluate(() => window.onlineBackToLanding());

  /* 房主 A：只出现「只能解散」弹窗 */
  await A.waitForFunction(() => {
    const m = document.getElementById('modalOverlay');
    return m && m.classList.contains('show') && m.textContent.indexOf('玩家离开') >= 0;
  }, null, { timeout: 5000 });
  const hostView = await A.evaluate(() => ({
    text: document.getElementById('modalContent').textContent,
    danger: document.querySelectorAll('#modalContent .act-btn.danger').length,
    takeover: document.querySelectorAll('#palette .takeover-bar').length,
    spells: document.querySelectorAll('#palette .spell-btn').length,
    locked: !!window.__modalLocked,
  }));
  console.log('host dialog', JSON.stringify(hostView));
  if (hostView.text.indexOf('玩家B') < 0 || hostView.text.indexOf('只能解散') < 0 || hostView.danger !== 1 || !hostView.locked) {
    throw new Error('房主离开弹窗不符合预期');
  }

  /* 锁背景：点遮罩不应关闭 */
  await A.evaluate(() => document.getElementById('modalOverlay').click());
  await A.waitForTimeout(80);
  const still = await A.evaluate(() => document.getElementById('modalOverlay').classList.contains('show'));
  if (!still) throw new Error('离开弹窗被背景点击关闭了');
  await A.screenshot({ path: path.join(__dirname, 'shots', '_departure-host.png') });

  /* 成员 C：收到等待房主解散提示 */
  await C.waitForTimeout(300);
  if (!dialogs.C.some(t => t.indexOf('玩家B') >= 0 && t.indexOf('等待房主解散') >= 0)) {
    throw new Error('成员未收到等待解散提示: ' + JSON.stringify(dialogs.C));
  }
  console.log('member alert ok:', JSON.stringify(dialogs.C));

  /* 房主解散 → 双端回首页 */
  await A.click('#modalContent .act-btn.danger');
  await A.waitForTimeout(200);
  const aBack = await A.evaluate(() => getComputedStyle(document.getElementById('landing')).display !== 'none');
  await C.waitForTimeout(400);
  const cBack = await C.evaluate(() => getComputedStyle(document.getElementById('landing')).display !== 'none');
  console.log('dissolved:', JSON.stringify({ aBack, cBack, cAlerts: dialogs.C }));
  if (!aBack || !cBack) throw new Error('解散后未回到首页');

  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  server.close();
});
