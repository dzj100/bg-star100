'use strict';
/* 《女巫的毒药》UI + 演出编排
   依赖：game.js（window.WP）→ audio.js（window.WPSFX）→ 本文件。
   同屏热座：所有私密信息（手牌、窥视结果、二选一）都走「只给自己看」遮挡页。 */
(function (root) {
  const WP = root.WP;
  const SFX = root.WPSFX;
  if (!WP) return;

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  const SAVE_KEY = 'witch-poison-state';
  const PREF_KEY = 'witch-poison-prefs';
  const THEME_META = {
    herb: { name: '药剂铺', desc: '牛皮纸 · 松针绿', color: '#EDE0C8' },
    lavender: { name: '奶油紫', desc: '奶油白 · 紫罗兰', color: '#F1EBFA' }
  };
  const LEGACY_NAMES = ['小女巫', '小巫师', '小魔女', '小魔法师'];

  let S = null;
  let screen = 'landing';
  let selected = null;
  let pick = null;
  let flowKey = '';
  let shownFace = [];
  let savedState = null;
  let prefs = loadPrefs();
  let giftOpen = false;
  let turnTimer = null;
  let turnBannerTimer = null;
  let modalCloseHook = null;

  /* ================= 存储 ================= */

  function loadPrefs() {
    const base = { sound: true, count: 2, names: [], avatars: [], theme: 'herb' };
    try {
      const raw = JSON.parse(localStorage.getItem(PREF_KEY));
      if (raw && typeof raw === 'object') {
        base.sound = raw.sound !== false;
        base.count = raw.count >= 2 && raw.count <= 4 ? raw.count : 2;
        base.theme = raw.theme === 'lavender' ? 'lavender' : 'herb';
        if (Array.isArray(raw.names)) {
          base.names = raw.names.map(function (n, i) {
            return n === LEGACY_NAMES[i] ? '' : n;
          });
        }
        if (Array.isArray(raw.avatars)) base.avatars = raw.avatars;
      }
    } catch (e) {}
    return base;
  }

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function save() {
    if (!S) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  }

  function loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
      return WP.restore(raw);
    } catch (e) {
      return null;
    }
  }

  /* ================= 工具 ================= */

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function av(v) {
    return WP.AVATARS.indexOf(v) >= 0 ? v : WP.AVATARS[0];
  }

  function vibrate(p) {
    if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} }
  }

  function toast(msg) {
    const rootEl = $('#toastRoot');
    if (!rootEl) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    rootEl.appendChild(el);
    while (rootEl.children.length > 3) rootEl.removeChild(rootEl.firstChild);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, 1800);
  }

  function setSoundUi() {
    const off = SFX ? SFX.isMuted() : !prefs.sound;
    const icon = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 9.5h3.4L13 5.2v13.6l-5.6-4.3H4z" fill="currentColor"/>' +
      '<path d="M16 8.4c1.5 1.7 1.5 5.5 0 7.2M18.7 5.6c2.9 3.1 2.9 9.7 0 12.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
      (off ? '<path d="M4 4l16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : '') +
      '</svg>';
    ['#btnSound', '#btnSound2'].forEach(function (sel) {
      const b = $(sel);
      if (!b) return;
      if (sel === '#btnSound') b.innerHTML = icon;
      else b.textContent = off ? '🔇' : '🔊';
      b.setAttribute('aria-label', off ? '打开音效' : '关闭音效');
    });
  }

  function toggleSound() {
    prefs.sound = !prefs.sound;
    if (SFX) SFX.setMuted(!prefs.sound);
    savePrefs();
    setSoundUi();
    if (prefs.sound && SFX) { SFX.init(); SFX.play('tap'); }
  }

  /* ================= 皮肤 ================= */

  function currentTheme() {
    return document.documentElement.dataset.theme === 'lavender' ? 'lavender' : 'herb';
  }

  function applyTheme(theme) {
    const t = THEME_META[theme] ? theme : 'herb';
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_META[t].color);
    return t;
  }

  function setTheme(theme) {
    prefs.theme = applyTheme(theme);
    savePrefs();
    if (SFX) SFX.play('tap');
    toast('已切换为「' + THEME_META[prefs.theme].name + '」');
  }

  function openThemeSheet() {
    const cur = currentTheme();
    const cards = Object.keys(THEME_META).map(function (id) {
      const meta = THEME_META[id];
      return '<button type="button" class="theme-card ' + (cur === id ? 'on' : '') + '" data-theme-choice="' + id + '">' +
        '<span class="theme-preview theme-preview-' + id + '"><i class="tp-card"></i><i class="tp-dot d1"></i><i class="tp-dot d2"></i></span>' +
        '<span class="theme-meta"><b>' + meta.name + '</b><small>' + meta.desc + '</small></span>' +
        '<span class="theme-check" aria-hidden="true">✓</span>' +
        '</button>';
    }).join('');
    openModal(
      '<div class="sheet-head"><h3>切换皮肤</h3><button class="icon-btn" id="themeClose" aria-label="关闭">✕</button></div>' +
      '<div class="sheet-body"><p class="theme-intro">选择后会立即应用到首页、对局、弹层与结算，并记住你的选择。</p>' +
      '<div class="theme-grid">' + cards + '</div></div>',
      { lock: false }
    );
    $('#themeClose').onclick = closeModal;
    $$('#modalRoot .theme-card').forEach(function (card) {
      card.onclick = function () {
        const id = card.dataset.themeChoice;
        closeModal();
        if (id !== currentTheme()) setTheme(id);
        renderAll();
      };
    });
  }

  /* ================= 屏幕切换 ================= */

  function showScreen(name) {
    ['landing', 'setup', 'game', 'over'].forEach(function (id) {
      const el = $('#screen-' + id);
      if (el) el.classList.toggle('hidden', id !== name);
    });
    screen = name;
    if (name === 'over') clearToasts();
    if (name !== 'game' && turnBannerTimer) {
      clearTimeout(turnBannerTimer);
      turnBannerTimer = null;
    }
  }

  function clearToasts() {
    const rootEl = $('#toastRoot');
    if (rootEl) rootEl.innerHTML = '';
  }

  function renderAll() {
    showScreen(screen);
    setSoundUi();
    if (screen === 'landing') {
      const btn = $('#btnContinue');
      if (btn) btn.classList.toggle('hidden', !savedState);
    }
    if (screen === 'game') {
      const board = $('#board');
      if (board && board.children.length !== 25) buildBoard(false);
      renderHud();
      renderStatus();
      renderBoard();
      renderAction();
      renderLog();
    }
    if (screen === 'over') renderOver();
  }

  /* ================= 首页 / 准备 ================= */

  function goSetup() {
    showScreen('setup');
    renderSetup();
  }

  function playerConfig(i) {
    return {
      name: prefs.names[i] || WP.DEFAULT_NAMES[i],
      avatar: av(prefs.avatars[i] || WP.AVATARS[i % WP.AVATARS.length])
    };
  }

  function renderSetup() {
    const seg = $('#countSeg');
    seg.innerHTML = [2, 3, 4].map(function (n) {
      return '<button type="button" class="seg-btn ' + (prefs.count === n ? 'on' : '') + '" data-count="' + n + '">' + n + ' 人</button>';
    }).join('');
    seg.onclick = function (e) {
      const b = e.target.closest('[data-count]');
      if (!b) return;
      prefs.count = parseInt(b.dataset.count, 10);
      savePrefs();
      SFX.play('tap');
      renderSetup();
    };

    const wrap = $('#setupPlayers');
    let html = '';
    for (let i = 0; i < prefs.count; i++) {
      const cfg = playerConfig(i);
      html += '<div class="sp-row" data-pi="' + i + '">' +
        '<button type="button" class="sp-avatar" data-av="' + i + '" title="点一下换头像">' + cfg.avatar + '</button>' +
        '<input class="sp-name" data-name="' + i + '" maxlength="8" value="' + esc(cfg.name) + '" placeholder="玩家 ' + (i + 1) + '">' +
        '<span class="sp-pos">P' + (i + 1) + '</span></div>';
    }
    wrap.innerHTML = html;

    wrap.querySelectorAll('[data-av]').forEach(function (btn) {
      btn.onclick = function () {
        const i = parseInt(btn.dataset.av, 10);
        const cfg = playerConfig(i);
        const idx = WP.AVATARS.indexOf(cfg.avatar);
        prefs.avatars[i] = WP.AVATARS[(idx + 1) % WP.AVATARS.length];
        savePrefs();
        SFX.play('tap');
        renderSetup();
      };
    });
    wrap.querySelectorAll('[data-name]').forEach(function (inp) {
      inp.oninput = function () {
        const i = parseInt(inp.dataset.name, 10);
        prefs.names[i] = inp.value.slice(0, 8);
        savePrefs();
      };
    });

    const firstSeg = $('#firstSeg');
    let fhtml = '<button type="button" class="seg-btn ' + (prefs.first == null || prefs.first === 'r' ? 'on' : '') + '" data-first="r">随机</button>';
    for (let i = 0; i < prefs.count; i++) {
      fhtml += '<button type="button" class="seg-btn ' + (prefs.first === i ? 'on' : '') + '" data-first="' + i + '">' + (i + 1) + ' 号位</button>';
    }
    firstSeg.innerHTML = fhtml;
    firstSeg.onclick = function (e) {
      const b = e.target.closest('[data-first]');
      if (!b) return;
      prefs.first = b.dataset.first === 'r' ? 'r' : parseInt(b.dataset.first, 10);
      savePrefs();
      SFX.play('tap');
      renderSetup();
    };

    $('#charPool').innerHTML = WP.CHARACTERS.map(function (c) {
      return '<div class="char-chip" title="' + esc(c.text) + '"><span class="cc-emoji">' + c.emoji + '</span><span class="cc-name">' + esc(c.name) + '</span></div>';
    }).join('');
  }

  function beginGame() {
    const names = [];
    const avatars = [];
    for (let i = 0; i < prefs.count; i++) {
      const cfg = playerConfig(i);
      const input = $('[data-name="' + i + '"]');
      const name = input && input.value.trim() ? input.value.trim().slice(0, 8) : cfg.name;
      names.push(name);
      avatars.push(avatarFor(i));
      prefs.names[i] = name;
    }
    prefs.names = names;
    prefs.avatars = avatars;
    savePrefs();
    const first = prefs.first === 'r' || prefs.first == null ? undefined : prefs.first;
    S = WP.newGame({
      playerCount: prefs.count,
      names: names,
      avatars: avatars,
      first: first,
      seed: (Date.now() >>> 0)
    });
    S.first = S.turn;
    savedState = S;
    selected = null;
    pick = null;
    flowKey = '';
    giftOpen = false;
    shownFace = S.grid.map(function (c) { return c.faceUp; });
    buildBoard(true);
    screen = 'game';
    save();
    renderAll();
    SFX.play('deal');
    syncFlow();
    scheduleStartBriefing();
  }

  function avatarFor(i) {
    const inp = $('[data-av="' + i + '"]');
    if (inp) return inp.textContent;
    return playerConfig(i).avatar;
  }

  /* ================= 牌阵 ================= */

  function buildBoard(animate) {
    const board = $('#board');
    if (!board) return;
    board.innerHTML = '';
    for (let i = 0; i < 25; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.i = String(i);
      if (animate) {
        btn.classList.add('deal-in');
        btn.style.animationDelay = (i * 16) + 'ms';
      }
      btn.innerHTML =
        '<span class="card-inner">' +
          '<span class="face back">' +
            '<span class="back-pot">🧪</span>' +
            '<span class="back-star bs1">✦</span>' +
            '<span class="back-star bs2">✧</span>' +
            '<span class="back-star bs3">✦</span>' +
          '</span>' +
          '<span class="face front">' +
            '<span class="c-badge"></span>' +
            '<span class="c-emoji"></span>' +
            '<span class="c-name"></span>' +
            '<span class="c-smoke"></span>' +
          '</span>' +
        '</span>';
      board.appendChild(btn);
    }
    shownFace = S ? S.grid.map(function (c) { return c.faceUp; }) : new Array(25).fill(false);
  }

  function pickValid(i) {
    if (!S) return false;
    const c = S.grid[i];
    if (!c || c.faceUp || c.discarded) return false;
    return !!pick;
  }

  function cellPickable(i) {
    if (!S || S.phase === 'over') return false;
    if (pick) return pickValid(i) && pick.cells.indexOf(i) < 0;
    if (S.pending) return false;
    return WP.canFlip(S, i);
  }

  function renderBoard() {
    const board = $('#board');
    if (!board || !S) return;
    if (board.children.length !== 25) buildBoard(false);
    S.grid.forEach(function (card, i) {
      const cell = board.children[i];
      if (!cell) return;
      const was = shownFace[i];
      const up = !!card.faceUp;
      const front = cell.querySelector('.front');
      const badge = cell.querySelector('.c-badge');
      const emoji = cell.querySelector('.c-emoji');
      const name = cell.querySelector('.c-name');

      if (up) {
        badge.textContent = card.badge || '';
        emoji.textContent = card.emoji;
        name.textContent = card.name;
        front.className = 'face front kind-' + card.key;
      } else {
        badge.textContent = '';
        emoji.textContent = '';
        name.textContent = '';
        front.className = 'face front';
      }

      if (up) {
        if (!was) {
          cell.classList.remove('instant');
          cell.classList.add('is-up');
        } else {
          cell.classList.add('instant');
          cell.classList.add('is-up');
        }
      } else {
        if (was) cell.classList.add('instant');
        cell.classList.remove('is-up');
      }

      cell.classList.toggle('gone', !!card.discarded);
      cell.classList.toggle('is-poison', card.kind === 'poison');
      cell.classList.toggle('pickable', cellPickable(i));
      const pickIdx = pick ? pick.cells.indexOf(i) : -1;
      const chosen = selected === i || pickIdx >= 0;
      cell.classList.toggle('selected', !!chosen);
      if (pickIdx >= 0) cell.dataset.pick = String(pickIdx + 1);
      else cell.removeAttribute('data-pick');
      let label = up ? (card.name + (card.points ? ' ' + card.points + '分' : '')) : '未翻开的牌';
      if (pickIdx >= 0) label += '，第 ' + (pickIdx + 1) + ' 张已选';
      cell.setAttribute('aria-label', label);
    });
    shownFace = S.grid.map(function (c) { return c.faceUp; });
  }

  function onCell(i) {
    if (!S) return;
    if (!pick) {
      if (S.pending && S.pending.type === 'forceFlip') return;
      if (!WP.canFlip(S, i)) return;
      if (selected === i) {
        confirmFlip();
      } else {
        selected = i;
        SFX.play('tap');
        renderBoard();
        renderAction();
      }
      return;
    }
    const k = pick.cells.indexOf(i);
    if (k >= 0) {
      pick.cells.splice(k, 1);
      renderBoard();
      renderAction();
      return;
    }
    if (!pickValid(i)) return;
    pick.cells.push(i);
    SFX.play('tap');
    if (pick.cells.length >= pick.need) {
      const cells = pick.cells.slice();
      const cb = pick.cb;
      pick = null;
      cb(cells);
    } else {
      renderBoard();
      renderAction();
    }
  }

  function confirmFlip() {
    if (selected == null || !S) return;
    const cell = selected;
    selected = null;
    const pi = S.acting;
    const card = S.grid[cell];
    const before = S.players[pi] ? S.players[pi].items.length : 0;
    const next = WP.flip(S, pi, cell);
    if (next === S) { act(next); return; }
    const gained = card && card.key === 'herb' ? next.players[pi].items.slice(before) : [];
    act(next);
    if (gained.length) {
      showGained(pi, gained[gained.length - 1], {
        title: '🌿 魔法草药 · 抽到的道具',
        note: '草药悄悄把这件道具放进了你的手牌，其他玩家看不到牌面。'
      });
    }
  }

  function startPick(type, need, cb, cancelable) {
    pick = { type: type, need: need, cells: [], cb: cb, cancelable: !!cancelable };
    selected = null;
    renderBoard();
    renderAction();
  }

  /* ================= 状态推进 ================= */

  function act(next) {
    if (!next || next === S) {
      SFX.play('error');
      return;
    }
    const prev = S;
    S = next;
    savedState = S;
    selected = null;
    pick = null;
    save();
    renderAll();
    afterState(prev);
    maybeTurnBanner(prev);
    syncFlow();
  }

  function afterState(prev) {
    const board = $('#board');
    const vignette = $('#vignette');
    const reveals = [];
    S.grid.forEach(function (c, i) {
      if (c.faceUp && !prev.grid[i].faceUp) reveals.push(i);
    });
    if (reveals.length) {
      setTimeout(function () { SFX.play('flip'); }, 30);
      vibrate(10);
    }
    const poison = reveals.some(function (i) { return S.grid[i].kind === 'poison' && !S.grid[i].discarded; });
    if (poison) {
      setTimeout(function () {
        if (board) board.classList.add('shake');
        if (vignette) vignette.classList.add('flash');
        SFX.play('poison');
        vibrate([30, 40, 60]);
        setTimeout(function () {
          if (board) board.classList.remove('shake');
          if (vignette) vignette.classList.remove('flash');
        }, 900);
      }, 360);
    }
    let coin = 0;
    let lost = 0;
    S.players.forEach(function (p, i) {
      const d = p.points - prev.players[i].points;
      if (d > 0) coin += d;
      if (d < 0) lost -= d;
      if (d) flyDelta(i, d);
    });
    const steal = coin > 0 && lost > 0;
    if (coin) setTimeout(function () { SFX.play('coin'); }, 320);
    if (steal) setTimeout(function () { SFX.play('steal'); }, 120);

    if (S.phase === 'over' && prev.phase !== 'over') {
      setTimeout(function () { SFX.play(S.result.mode === 'survivor' ? 'win' : 'score'); }, 520);
    }
  }

  function flyDelta(pi, delta) {
    const chip = document.querySelector('.pc[data-pi="' + pi + '"]');
    if (!chip) return;
    const el = document.createElement('span');
    el.className = 'pc-delta ' + (delta > 0 ? 'up' : 'down');
    el.textContent = (delta > 0 ? '+' : '') + delta;
    chip.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1000);
  }

  function syncFlow() {
    if (!S || screen !== 'game') return;
    const pend = S.pending;
    if (!pend) {
      flowKey = '';
      giftOpen = false;
      if (pick) { pick = null; renderBoard(); renderAction(); }
      return;
    }
    const key = S.turnNo + '|' + S.acting + '|' + pend.type + '|' + (pend.cards ? pend.cards.join(',') : '') + '|' + (pend.cell == null ? '' : pend.cell);
    if (key === flowKey) return;

    if (pend.type === 'gift') {
      flowKey = key;
      openGift(pend);
      return;
    }
    if (pend.type === 'stealTarget') {
      flowKey = key;
      openTargetPicker('🍭 棒棒糖 · 偷 3 分', pend.actor, function (t) {
        closeModal();
        act(WP.resolvePending(S, { target: t }));
      }, false);
      return;
    }
    if (pend.type === 'swap') {
      flowKey = key;
      toast('🔀 选择 2 张暗牌交换');
      startPick('swap', 2, function (cells) {
        SFX.play('shuffle');
        act(WP.resolvePending(S, { cells: cells }));
        toast('两张暗牌的位置已经调换');
      });
      return;
    }
    if (pend.type === 'peek3') {
      flowKey = key;
      toast('👁️ 选择 3 张暗牌查看');
      startPick('peek3', 3, function (cells) {
        const cards = cells.map(function (i) { return S.grid[i]; });
        act(WP.resolvePending(S, { cells: cells }));
        showPeek(cards, '窥视 · 3 张暗牌', cells);
      });
      return;
    }
    if (pend.type === 'peek1') {
      flowKey = key;
      toast('🔍 选择 1 张暗牌查看');
      startPick('peek1', 1, function (cells) {
        const card = S.grid[cells[0]];
        act(WP.resolvePending(S, { cell: cells[0] }));
        showPeek([card], '放大镜 · 偷看一张', cells);
      });
      return;
    }
    if (pend.type === 'forceFlip') {
      flowKey = key;
      const target = S.players[pend.target];
      toast('💪 替 ' + target.name + ' 翻一张牌');
      startPick('force', 1, function (cells) {
        act(WP.forceFlip(S, cells[0]));
      });
      return;
    }
    if (pend.type === 'antidote') {
      flowKey = key;
      pick = null;
      renderBoard();
      renderAction();
    }
  }

  /* ================= HUD / 状态 / 日志 ================= */

  function renderHud() {
    const hud = $('#hud');
    if (!hud || !S) return;
    hud.innerHTML = S.players.map(function (p, i) {
      const ch = WP.CHAR_BY_ID[p.character] || { emoji: '❔', name: '', text: '' };
      const active = S.turn === i && p.alive;
      const acting = S.acting === i && p.alive;
      return '<button type="button" class="pc ' + (active ? 'active' : '') + (acting && !active ? ' acting' : '') + (p.alive ? '' : ' dead') + '" data-pi="' + i + '" title="' + esc(ch.name + '：' + ch.text) + '">' +
        '<span class="pc-avatar">' + av(p.avatar) + '<span class="pc-char">' + ch.emoji + '</span></span>' +
        '<span class="pc-main"><span class="pc-name">' + esc(p.name) + '</span>' +
          '<span class="pc-charname">' + esc(ch.name) + '</span></span>' +
        '<span class="pc-stats"><b>💰 ' + p.points + '</b><i>🎴 ' + p.items.length + '</i></span>' +
        '<span class="pc-badges">' + (p.shield ? '<span class="badge shield" title="护身符生效中">🧿</span>' : '') +
          (p.doubleNext ? '<span class="badge double" title="下一张积分牌翻倍">×2</span>' : '') + '</span>' +
        (p.alive ? '' : '<span class="pc-skull">💀</span>') +
        '</button>';
    }).join('');
  }

  function renderStatus() {
    const bar = $('#statusbar');
    if (!bar || !S) return;
    const rem = WP.remaining(S);
    bar.innerHTML =
      '<span class="pill">第 ' + S.round + ' 回合</span>' +
      '<span class="pill">未翻食物 ' + rem.food + '</span>' +
      '<span class="pill poison">暗置毒药 ' + rem.poison + '</span>' +
      '<span class="pill soft">先手 ' + esc(S.players[S.first].name) + '</span>';
  }

  function renderLog() {
    const strip = $('#logstrip');
    if (!strip || !S || !S.log.length) return;
    const latest = S.log[S.log.length - 1];
    strip.className = 'logstrip tone-' + (latest.tone || 'dim');
    strip.innerHTML = '<span class="log-dot">•</span><span class="log-text">' + esc(latest.text) + '</span>';
  }

  /* ================= 操作栏 ================= */

  function renderAction() {
    const bar = $('#actionbar');
    if (!bar || !S) return;

    if (S.phase === 'over') {
      bar.innerHTML = '<div class="ab-prompt">对局结束，确认后查看最终结果。</div>' +
        '<div class="ab-btns"><button class="ab-btn primary" data-action="viewOver">查看结算</button></div>';
      return;
    }

    const p = S.players[S.turn];
    const ch = WP.CHAR_BY_ID[p.character];
    let prompt = '';
    let buttons = '';

    if (selected != null) {
      prompt = '要翻开这张牌吗？再点一次这张牌即可翻开。';
      buttons = '<button class="ab-btn" data-action="cancelSel">取消</button>' +
        '<button class="ab-btn primary" data-action="confirmFlip">翻开这张</button>';
      bar.innerHTML = '<div class="ab-prompt">' + prompt + '</div><div class="ab-btns">' + buttons + '</div>';
      return;
    }

    if (S.phase === 'antidote') {
      const actor = S.players[S.acting];
      const has = actor.items.indexOf('antidote') >= 0;
      prompt = '💊 ' + esc(actor.name) + ' 翻到了毒药！手里有解毒剂，用吗？';
      buttons = (has ? '<button class="ab-btn primary" data-action="useAntidote">使用解毒剂</button>' : '') +
        '<button class="ab-btn danger" data-action="declineAntidote">接受出局</button>';
      if (WP.canMagicianPeek(S, S.acting)) {
        buttons += '<button class="ab-btn" data-action="magicianPeek">🎩 魔术师窥视</button>';
      }
      bar.innerHTML = '<div class="ab-prompt">' + prompt + '</div><div class="ab-btns">' + buttons + '</div>';
      return;
    }

    if (pick) {
      const target = S.pending && S.pending.type === 'forceFlip' ? S.players[S.pending.target].name : '';
      const map = {
        peek3: '选择 3 张暗牌查看',
        swap: '选择 2 张暗牌交换',
        peek1: '选择 1 张暗牌查看',
        force: '替 ' + target + ' 翻一张牌',
        magician: '魔术师：选择 1 张暗牌查看'
      };
      prompt = (map[pick.type] || '选择暗牌') + '（' + pick.cells.length + '/' + pick.need + '）';
      buttons = '<button class="ab-btn" data-action="undoPick"' + (pick.cells.length ? '' : ' disabled') + '>重选</button>';
      if (pick.cancelable) buttons += '<button class="ab-btn" data-action="cancelPick">取消</button>';
      bar.innerHTML = '<div class="ab-prompt">' + esc(prompt) + '</div><div class="ab-btns">' + buttons + '</div>';
      return;
    }

    if (S.phase === 'buy') {
      const cost = WP.buyCost(S, S.turn);
      const can = WP.canBuy(S, S.turn);
      prompt = '翻牌安全！可花 ' + cost + ' 分买 1 张道具，或直接结束回合。';
      buttons =
        '<button class="ab-btn" data-action="hand">🎴 手牌 ' + p.items.length + '</button>' +
        '<button class="ab-btn primary" data-action="buy"' + (can ? '' : ' disabled') + '>买道具 · ' + cost + ' 分</button>' +
        '<button class="ab-btn" data-action="skipBuy">结束回合</button>';
      bar.innerHTML = '<div class="ab-prompt">' + prompt + '</div><div class="ab-btns">' + buttons + '</div>';
      return;
    }

    const extra = S.extraFlip;
    let base = '轮到 ' + p.name + '：可以先用技能/道具，然后翻一张牌。';
    if (extra) base = '⚡ 能量饮料！' + p.name + ' 还要再翻一张牌。';
    if (S.actionUsed) base = p.name + ' 已经用过技能/道具，现在翻一张牌。';
    prompt = base;

    buttons = '<button class="ab-btn" data-action="hand">🎴 手牌 ' + p.items.length + '</button>';

    if (ch && ch.timing === 'active') {
      if (p.skillUsed) {
        buttons += '<button class="ab-btn" disabled>' + ch.emoji + ' ' + ch.name + '（已用）</button>';
      } else {
        const canSkill = WP.canUseSkill(S, S.turn);
        buttons += '<button class="ab-btn skill" data-action="skill"' + (canSkill ? '' : ' disabled') + '>' + ch.emoji + ' ' + skillLabel(ch.id) + '</button>';
      }
    }
    if (p.character === 'magician' && S.magicianCharges > 0) {
      const can = WP.canMagicianPeek(S, S.turn);
      buttons += '<button class="ab-btn" data-action="magicianPeek"' + (can ? '' : ' disabled') + '>🎩 窥视暗牌</button>';
    }
    bar.innerHTML = '<div class="ab-prompt">' + esc(prompt) + '</div><div class="ab-btns">' + buttons + '</div>';
  }

  function skillLabel(id) {
    return {
      maiden: '跳过回合',
      rogue: '偷 3 分',
      white: '重洗暗牌',
      archer: '下张翻倍'
    }[id] || '使用技能';
  }

  /* ================= 操作分发 ================= */

  function onAction(action) {
    if (!S) return;
    if (action === 'confirmFlip') return confirmFlip();
    if (action === 'cancelSel') { selected = null; renderBoard(); renderAction(); return; }
    if (action === 'hand') return openHand();
    if (action === 'skill') return useSkillFlow();
    if (action === 'magicianPeek') return magicianPeekFlow();
    if (action === 'buy') {
      const pi = S.turn;
      const before = S.players[pi].items.length;
      const next = WP.buyItem(S, pi);
      if (next === S) { SFX.play('error'); return; }
      SFX.play('buy');
      const gained = next.pending ? [] : next.players[pi].items.slice(before);
      act(next);
      if (gained.length) {
        showGained(pi, gained[gained.length - 1], {
          title: '🎴 买到的道具',
          afterClose: function () {
            if (S && screen === 'game' && S.phase !== 'over') scheduleTurnBanner(S.turnNo, 80);
          }
        });
      } else if (!S.pending) toast('🎴 道具秘密收入手牌');
      return;
    }
    if (action === 'skipBuy') {
      act(WP.skipBuy(S, S.turn));
      return;
    }
    if (action === 'useAntidote') {
      act(WP.useAntidote(S, S.acting));
      toast('💊 解毒剂保住了你');
      return;
    }
    if (action === 'declineAntidote') return confirmDecline();
    if (action === 'undoPick') { if (pick) { pick.cells = []; renderBoard(); renderAction(); } return; }
    if (action === 'cancelPick') { pick = null; renderBoard(); renderAction(); return; }
    if (action === 'viewOver') { screen = 'over'; renderAll(); return; }
  }

  function useSkillFlow() {
    const pi = S.turn;
    const ch = WP.characterOf(S, pi);
    if (!ch || !WP.canUseSkill(S, pi)) return;

    if (ch.id === 'rogue') {
      openTargetPicker('🚬 老流氓 · 偷 3 分', pi, function (t) {
        closeModal();
        SFX.play('skill');
        act(WP.useSkill(S, pi, { target: t }));
      }, true);
      return;
    }
    if (ch.id === 'maiden') {
      openModal('<div class="sheet-head"><h3>💌 少女 · 跳过回合</h3></div>' +
        '<div class="sheet-body"><p class="sec-hint">跳过整个回合：不翻牌、不购买。整局只能使用一次。</p></div>' +
        '<div class="sheet-foot"><button class="btn btn-ghost" id="mNo">再想想</button><button class="btn btn-primary" id="mYes">跳过回合</button></div>', { lock: true });
      $('#mNo').onclick = closeModal;
      $('#mYes').onclick = function () { closeModal(); SFX.play('skill'); act(WP.useSkill(S, pi)); };
      return;
    }
    if (ch.id === 'white') {
      openModal('<div class="sheet-head"><h3>🕯️ 纯白之女 · 重洗暗牌</h3></div>' +
        '<div class="sheet-body"><p class="sec-hint">把所有未翻开的食物牌位置重新洗匀。已经翻开的牌不受影响。</p></div>' +
        '<div class="sheet-foot"><button class="btn btn-ghost" id="mNo">再想想</button><button class="btn btn-primary" id="mYes">洗牌</button></div>', { lock: true });
      $('#mNo').onclick = closeModal;
      $('#mYes').onclick = function () { closeModal(); SFX.play('shuffle'); act(WP.useSkill(S, pi)); toast('🕯️ 暗牌已经重新洗混'); };
      return;
    }
    if (ch.id === 'archer') {
      SFX.play('skill');
      act(WP.useSkill(S, pi));
      toast('🏹 下一张积分牌翻倍');
    }
  }

  function magicianPeekFlow() {
    if (!WP.canMagicianPeek(S, S.turn)) return;
    const pi = S.turn;
    startPick('magician', 1, function (cells) {
      const card = S.grid[cells[0]];
      SFX.play('skill');
      act(WP.magicianPeek(S, pi, cells[0]));
      showPeek([card], '🎩 魔术师窥视', cells);
    }, true);
    toast('🎩 选择一张暗牌查看');
  }

  function confirmDecline() {
    openModal('<div class="sheet-head"><h3>💀 不再挣扎？</h3></div>' +
      '<div class="sheet-body"><p class="sec-hint">不接受解毒剂就会出局，手牌道具会一起失去。</p></div>' +
      '<div class="sheet-foot"><button class="btn btn-ghost" id="mNo">还是喝药</button><button class="btn btn-danger" id="mYes">接受出局</button></div>', { lock: true });
    $('#mNo').onclick = closeModal;
    $('#mYes').onclick = function () { closeModal(); act(WP.declineAntidote(S, S.acting)); };
  }

  /* ================= 手牌 / 道具 ================= */

  function openHand() {
    if (!S) return;
    const pi = S.turn;
    const p = S.players[pi];
    openSecret('🎴 我的手牌 · ' + p.items.length + ' 张', p.name, function () {
      if (!p.items.length) {
        return '<div class="empty-hand">🕸️ 手里还没有道具<br><small>翻到魔法草药，或在翻牌后花 5 分购买</small></div>';
      }
      const hint = S.phase === 'buy'
        ? '已经完成翻牌，道具要等下次回合才能使用。'
        : (S.actionUsed ? '本回合已经用过技能/道具了。' : '点选一张道具立即使用。');
      return '<p class="sec-hint">' + hint + '</p><div class="hand-grid">' +
        p.items.map(function (id) {
          const it = WP.ITEMS[id];
          const usable = WP.canUseItem(S, pi, id);
          let foot;
          if (it.active) {
            foot = '<button class="btn btn-mini ' + (usable ? 'btn-primary' : '') + '" data-use="' + id + '"' + (usable ? '' : ' disabled') + '>' + (usable ? '使用' : '暂不可用') + '</button>';
          } else {
            foot = '<span class="hc-react">反应牌 · 翻到毒药时使用</span>';
          }
          return '<div class="hand-card ' + (usable ? '' : 'dim') + '">' +
            '<div class="hc-top"><span class="hc-emoji">' + it.emoji + '</span><span class="hc-name">' + esc(it.name) + '</span></div>' +
            '<p class="hc-text">' + esc(it.text) + '</p>' + foot + '</div>';
        }).join('') +
        '</div>';
    }, function (rootEl) {
      rootEl.querySelectorAll('[data-use]').forEach(function (btn) {
        btn.onclick = function () {
          const id = btn.dataset.use;
          closeModal();
          useItemFlow(id);
        };
      });
    });
  }

  function useItemFlow(id) {
    const pi = S.turn;
    const it = WP.ITEMS[id];
    if (!it) return;
    if (id === 'strength' || id === 'pickpocket') {
      openTargetPicker(it.emoji + ' ' + it.name, pi, function (t) {
        closeModal();
        SFX.play('item');
        act(WP.useItem(S, pi, id, { target: t }));
        if (id === 'pickpocket') toast('🖐️ 到手的 3 分真香');
      }, true);
      return;
    }
    SFX.play('item');
    act(WP.useItem(S, pi, id));
    if (id === 'charm') toast('🧿 护身符已戴上');
    if (id === 'midas') toast('🪙 点石成金 +7 分');
  }

  function openTargetPicker(title, actorPi, cb, cancelable) {
    if (!S) return;
    const others = WP.targetsFor(S, actorPi);
    openModal('<div class="sheet-head"><h3>' + esc(title) + '</h3></div>' +
      '<div class="sheet-body"><p class="sec-hint">选择一名存活的其他玩家</p><div class="targets">' +
      others.map(function (i) {
        const p = S.players[i];
        return '<button type="button" class="target" data-t="' + i + '">' +
          '<span class="t-av">' + av(p.avatar) + '</span>' +
          '<span class="t-name">' + esc(p.name) + '</span>' +
          '<span class="t-pt">💰 ' + p.points + '</span>' +
          (p.shield ? '<span class="t-flag">🧿</span>' : '') +
          '</button>';
      }).join('') +
      '</div></div>' +
      (cancelable ? '<div class="sheet-foot"><button class="btn btn-ghost" id="tgtCancel">取消</button></div>' : ''), { lock: true });
    $$('#modalRoot .target').forEach(function (b) {
      b.onclick = function () { cb(parseInt(b.dataset.t, 10)); };
    });
    if (cancelable && $('#tgtCancel')) $('#tgtCancel').onclick = closeModal;
  }

  function openGift(pend) {
    const actor = S.players[pend.actor];
    openSecret('🎁 二选一', actor.name, function () {
      return '<p class="sec-hint">选择 1 张收入手牌，另一张放回道具堆底。</p><div class="gift-grid">' +
        pend.cards.map(function (id) {
          const it = WP.ITEMS[id];
          return '<button type="button" class="gift-card" data-id="' + id + '">' +
            '<span class="gift-emoji">' + it.emoji + '</span>' +
            '<span class="gift-name">' + esc(it.name) + '</span>' +
            '<span class="gift-text">' + esc(it.text) + '</span>' +
            '<span class="gift-pick">留下这张</span></button>';
        }).join('') + '</div>';
    }, function (rootEl) {
      rootEl.querySelectorAll('.gift-card').forEach(function (btn) {
        btn.onclick = function () {
          SFX.play('item');
          closeModal();
          act(WP.resolvePending(S, { itemId: btn.dataset.id }));
          toast('🎴 道具已秘密入袋');
        };
      });
    }, true);
  }

  function showGained(pi, itemId, opts) {
    opts = opts || {};
    const it = WP.ITEMS[itemId];
    const actor = S && S.players[pi];
    if (!it || !actor) return;
    modalCloseHook = opts.afterClose || null;
    openSecret(opts.title || '🎴 获得的道具', actor.name, function () {
      return '<p class="sec-hint">' + esc(opts.note || '已经秘密加入你的手牌，其他玩家看不到牌面。') + '</p>' +
        '<div class="bought-card">' +
          '<span class="bought-emoji">' + it.emoji + '</span>' +
          '<span class="bought-name">' + esc(it.name) + '</span>' +
          '<p class="bought-text">' + esc(it.text) + '</p>' +
        '</div>';
    });
  }

  /* ================= 窥视结果 ================= */

  function foodEffectText(card) {
    if (!card) return '';
    if (card.kind === 'poison' || card.effect === 'poison') return '翻开即出局，除非有免死效果';
    if (card.points > 0) return '获得 ' + card.points + ' 点积分';
    return {
      steal: '选择一名对手，偷 3 分',
      double: '下一张积分牌翻倍',
      peek: '私密查看 1 张暗置牌',
      gainItem: '立即获得 1 张道具牌',
      extraFlip: '立即再翻 1 张牌'
    }[card.effect] || '';
  }

  function showPeek(cards, title, cells) {
    if (!S) return;
    const actor = S.players[S.acting];
    openSecret(title || '👁️ 偷看结果', actor.name, function () {
      return '<p class="sec-hint">只有你能看到，记住它。牌面按选择顺序排列，角标对应牌阵的「行、列」。</p><div class="peek-grid">' +
        cards.map(function (c, idx) {
          const cell = cells ? cells[idx] : null;
          const pos = cell == null ? '' :
            '<span class="pk-pos" title="第 ' + (Math.floor(cell / 5) + 1) + ' 行第 ' + (cell % 5 + 1) + ' 列">' +
              '<b>' + (idx + 1) + '</b> ' + (Math.floor(cell / 5) + 1) + '行' + (cell % 5 + 1) + '列</span>';
          return '<div class="peek-card kind-' + c.key + '">' +
            '<span class="pk-badge">' + (c.badge || '') + '</span>' +
            '<span class="pk-emoji">' + c.emoji + '</span>' +
            '<span class="pk-name">' + esc(c.name) + '</span>' +
            '<span class="pk-effect">' + esc(foodEffectText(c)) + '</span>' +
            pos + '</div>';
        }).join('') + '</div>';
    }, null);
  }

  /* ================= 弹窗 ================= */

  const SKILL_TIMING = {
    setup: '开局',
    onItem: '道具触发',
    passiveBuy: '购买被动',
    active: '主动',
    onPoison: '毒药触发'
  };

  function scheduleStartBriefing() {
    const token = S;
    setTimeout(function () {
      if (!S || S !== token || screen !== 'game' || S.phase === 'over') return;
      if ($('#modalBack')) return;
      openStartBriefing();
    }, 220);
  }

  function openStartBriefing() {
    if (!S) return;
    const first = S.players[S.first] || S.players[S.turn];
    const rows = S.players.map(function (p, i) {
      const ch = WP.CHAR_BY_ID[p.character] || { emoji: '❔', name: '未知', text: '', timing: '' };
      const tags = '<span class="brief-tag">' + esc(SKILL_TIMING[ch.timing] || '常驻') + '</span>' +
        (ch.once ? '<span class="brief-tag once">每局一次</span>' : '');
      return '<div class="brief-player' + (i === S.first ? ' first' : '') + '">' +
        '<span class="brief-av">' + av(p.avatar) + '<span class="brief-char">' + (ch.emoji || '❔') + '</span></span>' +
        '<span class="brief-main">' +
          '<span class="brief-top"><b class="brief-name">' + esc(p.name) + '</b>' +
            '<span class="brief-role">' + (ch.emoji || '') + ' ' + esc(ch.name) + '</span>' +
            (i === S.first ? '<span class="brief-first">先手</span>' : '') +
          '</span>' +
          '<span class="brief-skill">' + esc(ch.text) + '</span>' +
          '<span class="brief-tags">' + tags + '</span>' +
        '</span></div>';
    }).join('');
    openModal(
      '<div class="sheet-head brief-head"><div><h3>本局配置</h3><p>角色技能全程公开，确认后开始</p></div></div>' +
      '<div class="sheet-body brief-body">' +
        '<div class="brief-chips">' +
          '<span class="cfg-chip">' + S.players.length + ' 人局 · 5×5</span>' +
          '<span class="cfg-chip">先手 ' + esc(first.name) + '</span>' +
          '<span class="cfg-chip">25 食物</span>' +
          '<span class="cfg-chip">3 毒药</span>' +
          '<span class="cfg-chip">24 道具</span>' +
        '</div>' +
        '<div class="brief-list">' + rows + '</div>' +
      '</div>' +
      '<div class="sheet-foot"><button class="btn btn-primary" id="startGo">由 ' + esc(first.name) + ' 先手，开始游戏</button></div>',
      { cls: 'start-sheet', lock: true }
    );
    const go = $('#startGo');
    if (go) go.onclick = function () { SFX.play('tap'); closeModal(); };
  }

  function maybeTurnBanner(prev) {
    if (!S || screen !== 'game' || S.phase === 'over') return;
    if (!prev || S.turnNo <= prev.turnNo) return;
    const revealed = S.grid.some(function (c, i) { return c.faceUp && !prev.grid[i].faceUp; });
    scheduleTurnBanner(S.turnNo, revealed ? 950 : 24);
  }

  function scheduleTurnBanner(turnNo, delay) {
    if (turnBannerTimer) { clearTimeout(turnBannerTimer); turnBannerTimer = null; }
    turnBannerTimer = setTimeout(function () {
      turnBannerTimer = null;
      if (!S || screen !== 'game' || S.phase === 'over') return;
      if (S.turnNo !== turnNo || S.pending || pick) return;
      if ($('#modalBack')) return;
      if (S.flippedThisTurn || S.actionUsed) return;
      openTurnBanner(S.turn);
    }, delay);
  }

  function openTurnBanner(pi) {
    const p = S.players[pi];
    if (!p) return;
    const ch = WP.CHAR_BY_ID[p.character] || { emoji: '🔮', name: '女巫' };
    openModal(
      '<div class="turn-main">' +
        '<div class="turn-kicker">第 ' + S.round + ' 回合 · 轮转</div>' +
        '<div class="turn-avatar">' + av(p.avatar) + '<span class="turn-ch">' + (ch.emoji || '🔮') + '</span></div>' +
        '<h3>轮到 <b>' + esc(p.name) + '</b></h3>' +
        '<p>' + (ch.emoji || '🔮') + ' ' + esc(ch.name) + ' · 请把设备交给 TA</p>' +
        '<div class="turn-tip">技能 / 道具 → 翻 1 张牌 → 购买</div>' +
        '<button class="btn btn-primary turn-go" id="turnGo">开始回合 · 3s</button>' +
      '</div>',
      { cls: 'turn-sheet', lock: true }
    );
    const btn = $('#turnGo');
    if (!btn) return;
    let left = 3;
    btn.onclick = closeModal;
    turnTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) { closeModal(); return; }
      const b = $('#turnGo');
      if (b) b.textContent = '开始回合 · ' + left + 's';
    }, 1000);
  }

  function cancelTurnTimer() {
    if (turnTimer) { clearInterval(turnTimer); turnTimer = null; }
  }

  function openModal(inner, opts) {
    opts = opts || {};
    cancelTurnTimer();
    clearToasts();
    const rootEl = $('#modalRoot');
    rootEl.innerHTML = '<div class="modal-backdrop" id="modalBack"><div class="sheet ' + (opts.cls || '') + '">' + inner + '</div></div>';
    if (!opts.lock) {
      const back = $('#modalBack');
      back.addEventListener('click', function (e) {
        if (e.target === back) closeModal();
      });
    }
  }

  function closeModal() {
    cancelTurnTimer();
    const rootEl = $('#modalRoot');
    if (rootEl) rootEl.innerHTML = '';
    giftOpen = false;
    const hook = modalCloseHook;
    modalCloseHook = null;
    if (hook) hook();
  }

  function openSecret(title, actorName, buildBody, bindBody, lock) {
    cancelTurnTimer();
    clearToasts();
    const rootEl = $('#modalRoot');
    rootEl.innerHTML = '<div class="modal-backdrop" id="modalBack"><div class="sheet secret-sheet">' +
      '<div class="secret-cover">' +
        '<div class="secret-emoji">🤫</div>' +
        '<h3>' + esc(title) + '</h3>' +
        '<p>请把屏幕朝向自己<br>确认其他玩家没有偷看</p>' +
        '<button class="btn btn-primary" id="secOpen">我是 ' + esc(actorName) + '，打开</button>' +
        (lock ? '' : '<button class="btn btn-ghost" id="secClose">先不看</button>') +
      '</div></div></div>';

    if ($('#secClose')) $('#secClose').onclick = closeModal;

    $('#secOpen').onclick = function () {
      const body = buildBody();
      rootEl.innerHTML = '<div class="modal-backdrop" id="modalBack"><div class="sheet secret-sheet">' +
        '<div class="sheet-head"><h3>' + esc(title) + '</h3>' + (lock ? '' : '<button class="icon-btn" id="secClose2" aria-label="收起">✕</button>') + '</div>' +
        '<div class="sheet-body secret-body">' + body + '</div>' +
        (lock ? '' : '<div class="sheet-foot"><button class="btn btn-ghost" id="secClose3">收起</button></div>') +
        '</div></div>';
      if ($('#secClose2')) $('#secClose2').onclick = closeModal;
      if ($('#secClose3')) $('#secClose3').onclick = closeModal;
      if (bindBody) bindBody(rootEl);
    };
  }

  /* ================= 结算页 ================= */

  function renderOver() {
    if (!S || !S.result) return;
    const res = S.result;
    const names = res.winners.map(function (i) { return S.players[i].name; });
    const title = $('#overTitle');
    const sub = $('#overSub');
    const crown = $('#overCrown');
    if (res.mode === 'survivor') {
      crown.textContent = '👑';
      title.textContent = names[0] + ' 活到了最后！';
      sub.textContent = '毒药都被别人喝掉了～';
    } else {
      crown.textContent = '🏆';
      title.textContent = res.winners.length > 1 ? names.join(' & ') + ' 并列获胜！' : names[0] + ' 积分最高！';
      sub.textContent = '未使用的道具每张折算 4 分';
    }

    const rows = S.result.rows.slice().sort(function (a, b) { return b.total - a.total; });
    let html = rows.map(function (r) {
      const p = S.players[r.pi];
      const ch = WP.CHAR_BY_ID[p.character];
      const win = res.winners.indexOf(r.pi) >= 0;
      return '<div class="orow ' + (win ? 'win' : '') + '">' +
        '<span class="o-av">' + av(p.avatar) + '</span>' +
        '<span class="o-name">' + esc(p.name) + '<small>' + (ch ? ch.emoji + ' ' + ch.name : '') + '</small></span>' +
        '<span class="o-detail">💰 ' + r.points + ' ＋ 🎴 ' + r.items + '×4</span>' +
        '<span class="o-total">' + r.total + '</span>' +
        (win ? '<span class="o-crown">👑</span>' : '') +
        '</div>';
    }).join('');
    S.players.forEach(function (p, i) {
      if (p.alive) return;
      html += '<div class="orow dead"><span class="o-av">' + av(p.avatar) + '</span>' +
        '<span class="o-name">' + esc(p.name) + '<small>出局</small></span>' +
        '<span class="o-detail">💀 被毒倒</span><span class="o-total">—</span></div>';
    });
    $('#overRows').innerHTML = html;

    const conf = $('#confetti');
    conf.innerHTML = '';
    const colors = currentTheme() === 'herb'
      ? ['#B24A34', '#D6A13C', '#4E6B50', '#E2D7BE', '#933927']
      : ['#9C8AD6', '#F2C14E', '#FFB5A7', '#7FD1B9', '#E3637C'];
    for (let i = 0; i < 30; i++) {
      const s = document.createElement('span');
      s.className = 'confetti-bit';
      s.style.left = (Math.random() * 100) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.9) + 's';
      s.style.animationDuration = (2.2 + Math.random() * 1.4) + 's';
      s.style.transform = 'rotate(' + (Math.random() * 360) + 'deg)';
      conf.appendChild(s);
    }
  }

  function rematch() {
    if (!S) return;
    S = WP.rematch(S);
    savedState = S;
    selected = null;
    pick = null;
    flowKey = '';
    giftOpen = false;
    shownFace = S.grid.map(function (c) { return c.faceUp; });
    buildBoard(true);
    screen = 'game';
    save();
    renderAll();
    SFX.play('deal');
    syncFlow();
    scheduleStartBriefing();
  }

  /* ================= 规则 / 日志 / 角色 ================= */

  function openRules() {
    openModal(
      '<div class="sheet-head"><h3>📖 女巫的毒药 · 玩法</h3><button class="icon-btn" id="rulesClose" aria-label="关闭">✕</button></div>' +
      '<div class="sheet-body rules-body">' +
        '<h4>目标</h4>' +
        '<p>2~4 人同屏。25 张食物牌铺成 5×5，其中藏着 <b>3 张毒药</b>。活到最后，或牌阵只剩毒药时积分最高者获胜。</p>' +
        '<h4>每回合（严格按顺序）</h4>' +
        '<ol><li><b>技能/道具</b>（可选）：角色主动技能或主动道具，二选一。</li>' +
        '<li><b>翻 1 张牌</b>（必须）：结算食物或毒药。</li>' +
        '<li><b>购买</b>（可选）：花 5 分（小女孩 4 分）秘密抽 1 张道具。</li></ol>' +
        '<h4>食物牌</h4>' +
        '<table class="rules-table"><tr><th>牌</th><th>张数</th><th>效果</th></tr>' +
        '<tr><td>🧪 女巫的毒药</td><td>3</td><td>翻开即出局（除非免死）</td></tr>' +
        '<tr><td>🍎 苹果</td><td>6</td><td>+1 分</td></tr>' +
        '<tr><td>🥧 苹果派</td><td>3</td><td>+2 分</td></tr>' +
        '<tr><td>🍩 甜橙圈</td><td>2</td><td>+3 分</td></tr>' +
        '<tr><td>🍬 糖果</td><td>1</td><td>+5 分</td></tr>' +
        '<tr><td>🍭 棒棒糖</td><td>2</td><td>偷一名玩家 3 分</td></tr>' +
        '<tr><td>🍪 曲奇饼干</td><td>2</td><td>下一张积分牌翻倍</td></tr>' +
        '<tr><td>🔍 放大镜</td><td>2</td><td>私密查看 1 张暗牌</td></tr>' +
        '<tr><td>🌿 魔法草药</td><td>2</td><td>立即获得 1 张道具牌</td></tr>' +
        '<tr><td>🥤 能量饮料</td><td>2</td><td>立即再翻 1 张</td></tr></table>' +
        '<h4>毒药与免死</h4>' +
        '<p>护身符：毒牌弃置；守墓人：毒牌盖回并重洗（限一次）；解毒剂：免死并把毒牌盖回、所有暗牌重洗。都没有就出局，手牌道具作废。</p>' +
        '<h4>道具牌（8 种 × 3 张）</h4>' +
        '<div class="rules-items">' + Object.keys(WP.ITEMS).map(function (id) {
          const it = WP.ITEMS[id];
          return '<div><b>' + it.emoji + ' ' + esc(it.name) + '</b><span>' + esc(it.text) + '</span></div>';
        }).join('') + '</div>' +
        '<h4>角色牌（每人随机 1 张，公开）</h4>' +
        '<div class="rules-items">' + WP.CHARACTERS.map(function (c) {
          return '<div><b>' + c.emoji + ' ' + esc(c.name) + '</b><span>' + esc(c.text) + '</span></div>';
        }).join('') + '</div>' +
        '<h4>终局</h4>' +
        '<p>只剩 1 名存活玩家：直接获胜。所有非毒药食物都被翻开/弃置：存活玩家结算「积分 + 未用道具 × 4」，最高分获胜，可并列。</p>' +
        '<p class="dim">同屏热座：手牌、窥视结果等私密信息请轮流查看，别偷看哦。</p>' +
      '</div>' +
      '<div class="sheet-foot"><button class="btn btn-primary" id="rulesOk">知道了</button></div>',
      { lock: false, cls: 'rules-sheet' }
    );
    $('#rulesClose').onclick = closeModal;
    $('#rulesOk').onclick = closeModal;
  }

  function openLog() {
    if (!S) return;
    const items = S.log.slice(-100).reverse().map(function (l) {
      return '<div class="log-row tone-' + (l.tone || 'dim') + '">' + esc(l.text) + '</div>';
    }).join('');
    openModal('<div class="sheet-head"><h3>运行日志</h3><button class="icon-btn" id="logClose" aria-label="关闭">✕</button></div>' +
      '<div class="sheet-body log-body">' + items + '</div>', { lock: false });
    $('#logClose').onclick = closeModal;
  }

  function openPlayerInfo(pi) {
    if (!S || !S.players[pi]) return;
    const p = S.players[pi];
    const ch = WP.CHAR_BY_ID[p.character];
    openModal('<div class="sheet-head"><h3>' + av(p.avatar) + ' ' + esc(p.name) + '</h3><button class="icon-btn" id="piClose" aria-label="关闭">✕</button></div>' +
      '<div class="sheet-body char-info">' +
        '<div class="ci-head"><span class="ci-emoji">' + (ch ? ch.emoji : '❔') + '</span><div><b>' + (ch ? esc(ch.name) : '未知') + '</b><small>' + (p.alive ? '存活' : '已出局') + '</small></div></div>' +
        '<p class="ci-text">' + (ch ? esc(ch.text) : '') + '</p>' +
        '<div class="ci-stats"><span>💰 ' + p.points + ' 分</span><span>🎴 ' + p.items.length + ' 张道具</span>' +
        (p.shield ? '<span>🧿 护身符生效</span>' : '') + (p.doubleNext ? '<span>×2 下张翻倍</span>' : '') + '</div>' +
        (p.skillUsed && ch && ch.once ? '<p class="dim">技能本局已使用。</p>' : '') +
      '</div>', { lock: false });
    $('#piClose').onclick = closeModal;
  }

  /* ================= 重开 ================= */

  function confirmReset() {
    openModal('<div class="sheet-head"><h3>↺ 重新开始？</h3></div>' +
      '<div class="sheet-body"><p class="sec-hint">当前对局会被清空，回到首页。</p></div>' +
      '<div class="sheet-foot"><button class="btn btn-ghost" id="rNo">取消</button><button class="btn btn-danger" id="rYes">清空并回首页</button></div>', { lock: true });
    $('#rNo').onclick = closeModal;
    $('#rYes').onclick = function () {
      closeModal();
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      S = null;
      savedState = null;
      screen = 'landing';
      renderAll();
    };
  }

  /* ================= 初始化 ================= */

  function bind() {
    $('#btnStart').onclick = function () { SFX.init(); SFX.play('tap'); goSetup(); };
    $('#btnContinue').onclick = function () {
      const st = savedState || loadSaved();
      if (!st) return;
      S = st;
      savedState = S;
      screen = S.phase === 'over' ? 'over' : 'game';
      selected = null;
      pick = null;
      flowKey = '';
      giftOpen = false;
      shownFace = S.grid.map(function (c) { return c.faceUp; });
      buildBoard(false);
      renderAll();
      syncFlow();
    };
    $('#btnRules').onclick = function () { SFX.init(); openRules(); };
    $('#btnRules2').onclick = openRules;
    $('#btnSound').onclick = toggleSound;
    $('#btnSound2').onclick = toggleSound;
    ['#btnTheme', '#btnThemeSetup', '#btnTheme2'].forEach(function (sel) {
      const b = $(sel);
      if (b) b.onclick = function () { SFX.init(); openThemeSheet(); };
    });
    $('#btnSetupBack').onclick = function () { screen = 'landing'; renderAll(); };
    $('#btnBegin').onclick = beginGame;
    $('#btnHome').onclick = function () { screen = 'landing'; renderAll(); };
    $('#btnReset').onclick = confirmReset;
    $('#btnAgain').onclick = rematch;
    $('#btnOverHome').onclick = function () { screen = 'landing'; renderAll(); };
    $('#logstrip').onclick = openLog;
    $('#actionbar').addEventListener('click', function (e) {
      const b = e.target.closest('[data-action]');
      if (!b || b.disabled) return;
      onAction(b.dataset.action);
    });
    $('#hud').addEventListener('click', function (e) {
      const chip = e.target.closest('.pc');
      if (chip) openPlayerInfo(parseInt(chip.dataset.pi, 10));
    });
    $('#board').addEventListener('click', function (e) {
      const cell = e.target.closest('.cell');
      if (cell) onCell(parseInt(cell.dataset.i, 10));
    });
    document.addEventListener('pointerdown', function () {
      if (SFX) SFX.init();
    }, { once: true });
  }

  function init() {
    prefs = loadPrefs();
    applyTheme(prefs.theme);
    if (SFX) SFX.setMuted(!prefs.sound);
    savedState = loadSaved();
    bind();
    setSoundUi();
    screen = 'landing';
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
