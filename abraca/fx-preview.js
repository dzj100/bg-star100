'use strict';
/* fx-preview.js —— 双视口控制器：两个 iframe 各自跑真实游戏渲染
   actor   = 施法者本机（mySeat 就是施法者）
   watcher = 旁观者（mySeat 是施法者下家） */
(function () {
  const grid = document.getElementById('spellGrid');
  const info = document.getElementById('spellInfo');
  const nSeg = document.getElementById('nSeg');
  const replayBtn = document.getElementById('replayBtn');
  const loopBtn = document.getElementById('loopBtn');
  const frames = [
    { el: document.getElementById('frameActor'), view: 'actor' },
    { el: document.getElementById('frameWatcher'), view: 'watcher' }
  ];

  let N = 4;
  let current = -1;
  let loopTimer = null;
  let loopIdx = 0;

  if (location.protocol === 'file:') {
    const warn = document.createElement('div');
    warn.className = 'file-warn';
    warn.textContent = '⚠ 当前以 file:// 直接打开了页面，浏览器会把两个 iframe 当作跨域，点击无法生效。请改用本地 HTTP 服务访问（例如 VS Code 的 Live Server，或在仓库根目录起一个静态服务后打开 /abraca/fx-preview.html）。';
    document.querySelector('.toolbar').prepend(warn);
  }

  function numOf(v) { return String(v + 1); }

  /* 8 号槽位不是法术：出包（巨龙失败）演示 */
  const FIZZLE = 8;
  const CASES = AB.SPELLS.slice();
  CASES.push({
    icon: '💥', color: '#c98d8d', short: '出包',
    name: '出包 · 巨龙失败',
    desc: '宣称巨龙但手里其实没有：哑炮烟雾 + 弃牌灰环，掷骰后自扣 d 血。'
  });

  /* ---------- 法术按钮 ---------- */
  CASES.forEach(function (sp, v) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'spell-btn';
    b.style.setProperty('--c', sp.color);
    b.dataset.v = String(v);
    b.innerHTML = '<span class="si">' + sp.icon + '</span>'
      + '<span class="sn">' + (v === FIZZLE ? '!' : numOf(v)) + '</span>'
      + '<span class="st">' + sp.short + '</span>';
    b.addEventListener('click', function () { play(v, false); });
    grid.appendChild(b);
  });

  function markActive(v) {
    const bs = grid.querySelectorAll('.spell-btn');
    for (let i = 0; i < bs.length; i++) bs[i].classList.toggle('active', +bs[i].dataset.v === v);
    const sp = CASES[v];
    info.innerHTML = '<b>' + sp.icon + ' ' + (v === FIZZLE ? '' : numOf(v) + ' · ') + sp.name + '</b> · ' + sp.desc;
  }

  /* ---------- 帧控制 ---------- */
  function frameUrl(view) { return 'fx-preview-frame.html?view=' + view + '&n=' + N; }

  function callPlay(el, v) {
    try {
      const w = el.contentWindow;
      if (w && typeof w.__fxPlay === 'function') { w.__fxPlay(v); return true; }
    } catch (e) { /* 帧未就绪 */ }
    return false;
  }

  function play(v, fromLoop) {
    if (v == null || v < 0 || v >= CASES.length) return;
    if (!fromLoop && loopTimer) stopLoop();
    current = v;
    markActive(v);
    frames.forEach(function (f) { callPlay(f.el, v); });
  }

  function loadFrames() {
    frames.forEach(function (f) { f.el.src = frameUrl(f.view); });
  }

  /* 帧加载完成时，如果有当前法术就补播（人数切换 / 首次加载） */
  frames.forEach(function (f) {
    f.el.addEventListener('load', function () {
      if (current >= 0) callPlay(f.el, current);
    });
  });

  /* ---------- 连播 ---------- */
  function startLoop() {
    loopIdx = current >= 0 ? current : 0;
    loopBtn.textContent = '⏸ 停止连播';
    play(loopIdx, true);
    loopTimer = setInterval(function () {
      loopIdx = (loopIdx + 1) % CASES.length;
      play(loopIdx, true);
    }, 2800);
  }
  function stopLoop() {
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
    loopBtn.textContent = '▶ 连播全部';
  }
  loopBtn.addEventListener('click', function () { loopTimer ? stopLoop() : startLoop(); });

  replayBtn.addEventListener('click', function () {
    if (current >= 0) play(current, true);
    else play(0, true);
  });

  /* ---------- 人数 ---------- */
  nSeg.addEventListener('click', function (e) {
    const b = e.target.closest('button[data-n]');
    if (!b) return;
    const n = +b.dataset.n;
    if (n === N) return;
    N = n;
    const bs = nSeg.querySelectorAll('button');
    for (let i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i] === b);
    loadFrames(); /* 加载完成后自动补播当前法术 */
  });

  /* ---------- 键盘 1–9 ---------- */
  window.addEventListener('keydown', function (e) {
    if (e.key >= '1' && e.key <= '9') {
      play(+e.key - 1, false);
    } else if (e.key === 'r' || e.key === 'R') {
      if (current >= 0) play(current, true);
    }
  });

  /* ---------- 缩放适配：内容仍是 390×844，仅整体等比缩放 ---------- */
  function fit() {
    const main = document.querySelector('main');
    const holder = document.querySelector('.holder');
    if (!main || !holder) return;
    const twoCol = window.innerWidth >= 900;
    const holderTop = holder.getBoundingClientRect().top;
    const availH = window.innerHeight - holderTop - 40;
    const availW = main.clientWidth - 36 - (twoCol ? 26 : 0);
    let z = Math.min(1, availH / 844, (twoCol ? availW / 2 : availW) / 390);
    z = Math.max(0.58, z);
    document.documentElement.style.setProperty('--z', z.toFixed(4));
  }
  window.addEventListener('resize', fit);
  fit();

  loadFrames();
})();
