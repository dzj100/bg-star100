/* 本地联机双端验证：真实 online.js/render.js/fx.js，仅把 net.js 换成内存服务器 */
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

  async function openPage() {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    await page.goto(base);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('init-loading-overlay')).display === 'none');
    return page;
  }

  const A = await openPage();
  const B = await openPage();

  /* A 建房 */
  await A.evaluate(() => window.showOnlineLobby());
  A.once('dialog', d => d.accept('房主A'));
  await A.evaluate(() => window.onCreateRoom());
  await A.waitForSelector('.room-code');
  const code = (await A.textContent('.room-code')).trim();
  console.log('room', code);

  /* B 加入 */
  await B.evaluate(() => window.showOnlineLobby());
  await B.fill('#joinCode', code);
  await B.fill('#joinName', '玩家B');
  await B.click('.lobby-btn.sec');
  await B.waitForSelector('.lobby-sub');
  await A.waitForTimeout(300); /* 等 A 轮询到新座位 */

  /* A 开始 */
  await A.evaluate(() => window.startOnlineGame());
  await A.waitForFunction(() => document.querySelectorAll('#stage .seat').length === 2, null, { timeout: 5000 });
  await B.waitForFunction(() => document.querySelectorAll('#stage .seat').length === 2, null, { timeout: 5000 });
  await B.waitForTimeout(300);

  /* A（座位0）注入雷暴并施放 */
  await A.evaluate(() => {
    const S = AG.S;
    const at = S.leftCards.findIndex(id => AB.rankOf(id) === 4);
    const id = S.leftCards.splice(at, 1)[0];
    S.playerCards[0][0] = id;
    ABR.render();
  });
  await A.waitForTimeout(100);
  await A.locator('#palette .spell-btn').nth(4).click();
  await A.waitForTimeout(80);
  await A.click('#modalContent .act-btn.primary');
  await B.waitForTimeout(400); /* B 轮询 + 特效播放中 */

  const b1 = await B.evaluate(() => ({
    floats: [].map.call(document.querySelectorAll('#stage .fx-float'), e => e.textContent),
    proj: document.querySelectorAll('#stage .fx-proj').length,
    layers: document.querySelectorAll('#stage .fx-layer').length,
    stats: window.AGFX.stats(),
    turn: AG.S.playerId, state: AG.S.state
  }));
  console.log('B sees lightning:', JSON.stringify(b1));
  await B.screenshot({ path: path.join(__dirname, 'shots', '_remote-b-lightning.png') });

  /* A 连击火球（6 ≥ 4），目标上家 = B 的座位 */
  await A.evaluate(() => {
    const S = AG.S;
    const at = S.leftCards.findIndex(id => AB.rankOf(id) === 6);
    const id = S.leftCards.splice(at, 1)[0];
    S.playerCards[0][1] = id;
    ABR.render();
  });
  await A.waitForTimeout(100);
  await A.locator('#palette .spell-btn').nth(6).click();
  await A.waitForTimeout(80);
  await A.click('#modalContent .act-btn.primary');
  await B.waitForTimeout(250);

  const b2 = await B.evaluate(() => ({
    floats: [].map.call(document.querySelectorAll('#stage .fx-float'), e => e.textContent),
    proj: document.querySelectorAll('#stage .fx-proj').length,
    layers: document.querySelectorAll('#stage .fx-layer').length,
    stats: window.AGFX.stats()
  }));
  console.log('B sees fire:', JSON.stringify(b2));
  await B.screenshot({ path: path.join(__dirname, 'shots', '_remote-b-fire.png') });

  /* A 自己的视角同帧也应有特效（本地不受回声影响） */
  const a2 = await A.evaluate(() => ({
    floats: [].map.call(document.querySelectorAll('#stage .fx-float'), e => e.textContent),
    layers: document.querySelectorAll('#stage .fx-layer').length
  }));
  console.log('A sees fire:', JSON.stringify(a2));

  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  server.close();
});
