'use strict';
/* abraca/render.js —— 圆桌渲染（wizard 椭圆环） + 施法台 + 首页/规则
   世界坐标 360×640，#stage 等比缩放居中。自己永远在正下方（slot 0）。 */
(function () {
  const AB = window.AB;
  const AG = { S: null, mySeat: 0, isHost: false };
  window.AG = AG;

  const W = 360, H = 640;

  /* 座位徽记（自绘 SVG，每个座位一种北欧符印） */
  const AV_SIGILS = [
    '<circle cx="12" cy="12" r="3.4"/><path d="M12 2.6v4M12 17.4v4M2.6 12h4M17.4 12h4M5.4 5.4l2.8 2.8M15.8 15.8l2.8 2.8M18.6 5.4l-2.8 2.8M8.2 15.8l-2.8 2.8"/>',
    '<path d="M12 3.8 17.6 13H6.4zM12 20.2 6.4 11h11.2z"/>',
    '<path d="M14.6 3.3a8.4 8.4 0 1 0 4.3 12.6A7 7 0 0 1 14.6 3.3z"/><circle cx="17.9" cy="6.1" r="1.05" fill="currentColor" stroke="none"/>',
    '<path d="M12 4.6 19.4 12 12 19.4 4.6 12z"/><circle cx="12" cy="12" r="2.7"/>',
    '<path d="M12 21.2V4.6M12 3.2l-2.5 4 2.5-1.1 2.5 1.1z"/><path d="M8.6 16.4a3.4 3.4 0 0 0 6.8 0"/>',
    '<path d="M3.6 9.4c2.1-2.1 4.2-2.1 6.3 0s4.2 2.1 6.3 0 2.1-1.4 4.2.7M3.6 15.4c2.1-2.1 4.2-2.1 6.3 0s4.2 2.1 6.3 0 2.1-1.4 4.2.7"/>'
  ];
  function avatarSvg(i) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + AV_SIGILS[i % AV_SIGILS.length] + '</svg>';
  }
  function backSigil() {
    return '<svg class="back-sigil" viewBox="0 0 40 52" fill="none" stroke="currentColor" aria-hidden="true">'
      + '<circle cx="20" cy="26" r="13.5" stroke-width="1"/>'
      + '<circle cx="20" cy="26" r="5" stroke-width="1.2"/>'
      + '<path d="M20 9v34M6 26h28M10.1 16.1l19.8 19.8M29.9 16.1 10.1 35.9" stroke-width=".7" opacity=".65"/>'
      + '<circle cx="20" cy="26" r="1.5" fill="currentColor" stroke="none"/>'
      + '<circle cx="20" cy="3.6" r="1.1" fill="currentColor" stroke="none"/>'
      + '<circle cx="20" cy="48.4" r="1.1" fill="currentColor" stroke="none"/>'
      + '</svg>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function slotOf(seatIndex) {
    const N = AG.S ? AG.S.N : 1;
    return ((seatIndex - AG.mySeat) % N + N) % N;
  }
  function spellOf(v) { return AB.SPELLS[v]; }
  function numOf(v) { return v + 1; } /* 展示用编号 1..8 */

  /* 估算名牌宽度（世界单位）：CJK/emoji 近似 1em，拉丁字符约 0.58em */
  function textW(str, px) {
    let w = 0;
    for (const ch of String(str || '')) {
      const code = ch.codePointAt(0);
      w += code > 0x2e7f ? px : px * 0.58;
    }
    return w;
  }

  /* ---------------- 舞台缩放 ---------------- */
  function fitStage() {
    const wrap = document.getElementById('stageWrap');
    const stage = document.getElementById('stage');
    if (!wrap || !stage) return;
    const k = Math.min((wrap.clientWidth - 8) / W, (wrap.clientHeight - 8) / H);
    stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')';
  }
  window.addEventListener('resize', fitStage);

  /* ---------------- 座位视图 ---------------- */
  function heartsHtml(hp) {
    let h = '';
    for (let i = 0; i < AB.MAX_HP; i++) h += '<i class="hp-dot' + (i < hp ? ' on' : '') + '"></i>';
    return '<span class="hp">' + h + '</span>';
  }

  function gemHtml(v, extraCls) {
    const sp = spellOf(v);
    return '<span class="gem ' + (extraCls || '') + '" style="--c:' + sp.color + '">'
      + '<b class="gv">' + numOf(v) + '</b>'
      + '<span class="gi">' + sp.icon + '</span></span>';
  }

  /* 舞台在视口内的水平可视范围（世界坐标）：舞台等比缩放后两侧常有余量，
     座位信息与手牌据此吸附，避免窄屏或边缘座位被裁掉。 */
  function stageBounds() {
    const wrap = document.getElementById('stageWrap');
    const stage = document.getElementById('stage');
    if (!wrap || !stage) return { minX: 4, maxX: W - 4 };
    const wr = wrap.getBoundingClientRect(), st = stage.getBoundingClientRect();
    const k = st.width / W || 1;
    return {
      minX: (wr.left - st.left) / k + 4,
      maxX: (wr.right - st.left) / k - 4,
    };
  }

  function seatHtml(seatIndex, bounds) {
    const S = AG.S, N = S.N;
    const slot = slotOf(seatIndex);
    const pos = AB.seatPos(slot, N);
    const isMe = seatIndex === AG.mySeat;
    const active = !S.finish && S.state !== 'WAIT_SHUFFLE' && S.playerId === seatIndex;
    const isWinner = S.finish && S.winners.indexOf(seatIndex) >= 0;
    const ctl = controlPid();
    const secN = S.playerSecrets[seatIndex].length;

    let cls = 'seat';
    if (isMe) cls += ' me';
    if (active) cls += ' active';
    if (isWinner) cls += ' winner';

    let chip = '<div class="seat-chip">'
      + '<span class="av" style="--c:' + (['#e8b15b', '#7fd1c1', '#e08fb0', '#8fb6ff', '#b79bf0'][seatIndex % 5]) + '">' + avatarSvg(seatIndex) + '</span>'
      + '<span class="nm" title="' + esc(S.names[seatIndex]) + '">' + esc(S.names[seatIndex]) + (isMe ? ' (你)' : '') + '</span>'
      + '</div>'
      + '<div class="seat-meta">' + heartsHtml(S.hps[seatIndex])
      + '<span class="sc">★' + S.scores[seatIndex] + '</span>'
      + (secN ? '<span class="sec' + (isMe ? ' mine' : '') + '"' + (isMe ? ' onclick="ABR.showSecrets()" role="button" title="查看我的秘密宝石"' : '') + '>🦉' + secN + '</span>' : '')
      + '</div>';

    /* 信息块整体水平吸附：座位中心仍压在桌沿上，信息不超出可视区 */
    const nmText = (S.names[seatIndex] || '') + (isMe ? ' (你)' : '');
    const nameW = Math.ceil(textW(nmText, 18));
    const infoW = Math.max(24 + 7 + nameW + 22, 58 + 6 + 36 + (secN ? 6 + 42 : 0)) + 2;
    const half = infoW / 2;
    const sx = Math.min(Math.max(pos.x, bounds.minX + half), bounds.maxX - half) - pos.x;

    /* 他人手牌（正面）：字号/牌面放大；环心内侧放置，1v1 单行铺开，
       其余 3 张一行。托盘同样水平吸附。4 人以上一律置于名牌上方，
       避免顶座位手牌压住轮次徽章、左右座位手牌相互叠压。 */
    let hand = '';
    const above = N >= 4 ? true : (pos.y >= AB.CENTER.y - 10);
    if (!isMe && S.playerCards[seatIndex].length) {
      const cards = S.playerCards[seatIndex];
      const single = N === 2;
      const rows = single ? 1 : Math.ceil(cards.length / 3);
      const hw = single ? (cards.length * 32 + (cards.length - 1) * 3 + 8) : 110;
      const hh = rows * 38 + (rows - 1) * 3 + 8;
      const halfH = 29;
      const hx = Math.min(Math.max(pos.x, bounds.minX + hw / 2), bounds.maxX - hw / 2);
      const top = above ? (pos.y - halfH - 6 - hh) : (pos.y + halfH + 6);
      hand = '<div class="mini-hand' + (single ? ' row' : '') + '" style="left:' + hx + 'px;top:' + top + 'px;">'
        + cards.map(function (id) { return gemHtml(AB.rankOf(id)); }).join('')
        + '</div>';
    }

    if (active && ctl === seatIndex) {
      chip += '<span class="acting-tag">施法中</span>';
    }

    return '<div class="' + cls + (above && !isMe ? ' hand-above' : '') + '" data-seat="' + seatIndex
      + '" style="left:' + pos.x + 'px;top:' + pos.y + 'px;--sx:' + sx.toFixed(1) + 'px;">' + chip + '</div>' + hand;
  }

  function myHandHtml() {
    const S = AG.S;
    const cards = S.playerCards[AG.mySeat] || [];
    const n = cards.length;
    if (!n) return '<div class="my-hand-label">你的手牌已清空</div>';
    const cw = 58, gap = 8;
    const total = n * cw + (n - 1) * gap;
    let x = (W - total) / 2;
    const y = 552;
    /* 结算阶段亮出自己手牌，让玩家看到本轮真实持牌 */
    if (S.state === 'WAIT_SHUFFLE') {
      let out = '<div class="my-hand-label revealed">你的手牌 · 结算亮牌</div>';
      for (let i = 0; i < n; i++) {
        const v = AB.rankOf(cards[i]), sp = spellOf(v);
        out += '<div class="my-reveal-card" style="left:' + (x + i * (cw + gap)) + 'px;top:' + y + 'px;'
          + 'transform:rotate(' + ((i - (n - 1) / 2) * 5) + 'deg);--c:' + sp.color + '">'
          + '<b class="mrc-num">' + numOf(v) + '</b>'
          + '<span class="mrc-ico">' + sp.icon + '</span>'
          + '<span class="mrc-name">' + sp.short + '</span>'
          + '</div>';
      }
      return out;
    }
    let out = '<div class="my-hand-label">你的手牌 · 你看不见</div>';
    for (let i = 0; i < n; i++) {
      out += '<div class="my-back" style="left:' + (x + i * (cw + gap)) + 'px;top:' + y + 'px;transform:rotate(' + ((i - (n - 1) / 2) * 5) + 'deg)">' + backSigil() + '</div>';
    }
    return out;
  }

  function centerHtml() {
    const S = AG.S;
    const lo = S.lastOp || {};
    let dice = '';
    if (lo.dice && (lo.type === 'DICE' || lo.card === AB.DRAGON || lo.card === AB.DREAM)) {
      dice = '<div class="dice">🎲<b>' + lo.dice + '</b></div>';
    }
    return ''
      + '<div class="round-badge">第 ' + (S.round + 1) + ' 轮</div>'
      + '<div class="pile pile-draw"><span class="p-ico">🂠</span><b>' + S.leftCards.length + '</b><span class="p-lbl">摸牌</span></div>'
      + '<div class="pile pile-secret"><span class="p-ico">✦</span><b>' + S.secretCards.length + '</b><span class="p-lbl">宝库</span></div>'
      + '<div class="pile pile-used"><span class="p-ico">✕</span><b>' + S.usedCards.length + '</b><span class="p-lbl">弃牌</span></div>'
      + dice;
  }

  /* ---------------- 操作记录 ---------------- */
  function hpMarks(e) {
    const S = AG.S, parts = [];
    (e.dm || []).forEach(function (x) { parts.push('<i class="lg-dm">' + esc(S.names[x[0]]) + ' −' + x[1] + '</i>'); });
    (e.hl || []).forEach(function (x) { parts.push('<i class="lg-hl">' + esc(S.names[x[0]]) + ' +' + x[1] + '</i>'); });
    return parts.join(' ');
  }
  function logText(e) {
    if (!e) return '';
    const S = AG.S;
    const nm = esc(S.names[e.p] || '?');
    if (e.t === 'next') return '第 ' + e.r + ' 轮开始 · ' + nm + ' 先手';
    if (e.t === 'use') {
      const sp = spellOf(e.c);
      let s = (e.ok ? nm + ' 施放 ' : nm + ' 失败！声称 ') + sp.icon + sp.short;
      if (e.d) s += ' · 🎲' + e.d;
      const marks = hpMarks(e);
      if (marks) s += ' · ' + marks;
      if (e.clear) s += ' · <b class="lg-win">清手 +3</b>';
      return s;
    }
    if (e.t === 'take') return nm + ' 取走 1 张秘密宝石（宝库余 ' + e.rest + '）';
    if (e.t === 'stop') return nm + ' 停止 · 补 ' + e.drew + ' 张过场';
    if (e.t === 'round') {
      const why = { clear: '清手', kill: '击杀', self: '施法失败扣血' }[e.reason] || '结算';
      const gains = [];
      for (let k = 0; k < S.N; k++) if (e.gains[k]) gains.push(esc(S.names[k]) + ' +' + e.gains[k]);
      let s = '第 ' + e.r + ' 轮结束（' + why + '）' + (gains.length ? ' · ' + gains.join('，') : '');
      if (e.finish) s += ' · <b class="lg-win">🏆 ' + e.winners.map(function (w) { return esc(S.names[w]); }).join('、') + ' 获胜</b>';
      return s;
    }
    return '';
  }
  function updateLogBar() {
    const bar = document.getElementById('logBar'), line = document.getElementById('logLine');
    if (!bar || !line) return;
    const S = AG.S, log = (S && S.log) || [];
    if (!log.length) { bar.style.display = 'none'; return; }
    bar.style.display = 'flex';
    line.innerHTML = logText(log[log.length - 1]);
  }
  function openLog() {
    const S = AG.S; if (!S || !S.log || !S.log.length) return;
    const list = S.log.slice().reverse();
    let body = '', shownRound = -1;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.r !== shownRound) { body += '<div class="lg-round">第 ' + e.r + ' 轮</div>'; shownRound = e.r; }
      body += '<div class="lg-row' + (i === 0 ? ' latest' : '') + '">'
        + (i === 0 ? '<span class="lg-tag">最新</span>' : '')
        + '<span class="lg-txt">' + logText(e) + '</span></div>';
    }
    openModal('<h2>📜 操作记录</h2>'
      + '<p class="lg-meta">最近操作在前 · 共 ' + S.log.length + ' 步</p>'
      + '<div class="lg-list">' + body + '</div>'
      + '<button class="act-btn primary wide" onclick="closeModal()">关闭</button>');
  }

  /* ---------------- 谁在操控（仅自己座位） ---------------- */
  function controlPid() {
    const S = AG.S;
    if (!S || S.finish) return null;
    if (S.state === 'WAIT_SHUFFLE') return null;
    return S.playerId === AG.mySeat ? S.playerId : null;
  }

  /* ---------------- 施法台 ---------------- */
  function paletteHtml() {
    const S = AG.S;
    if (!S) return '';
    if (S.finish) return finishPalette();
    if (S.state === 'WAIT_SHUFFLE') return roundSummaryPalette();

    const ctl = controlPid();
    if (ctl === null) {
      const nm = esc(S.names[S.playerId] || '?');
      const ph = ({ WAIT_DICE: '正在掷骰', WAIT_SEE: '正在取秘密牌' })[S.state] || '行动中';
      return '<div class="waiting-bar">👀 等待 <b>' + nm + '</b> ' + ph + '…</div>';
    }

    /* 8 法术按钮 */
    let grid = '<div class="spell-grid">';
    for (let v = 0; v <= 7; v++) {
      const sp = spellOf(v);
      const enabled = AB.canDeclare(S, ctl, v);
      const used = AB.usedCount(S, v), tot = AB.copiesOf(v);
      grid += '<button class="spell-btn' + (enabled ? '' : ' off') + '" style="--c:' + sp.color + '"'
        + (enabled ? ' onclick="openSpellConfirm(' + v + ')"' : ' disabled') + '>'
        + '<span class="sb-ico">' + sp.icon + '</span>'
        + '<span class="sb-num">' + numOf(v) + '</span>'
        + '<span class="sb-name">' + sp.short + '</span>'
        + '<span class="sb-used" title="全场已用 / 该法术总张数">' + used + '/' + tot + '</span>'
        + '</button>';
    }
    grid += '</div>';

    let acts = '<div class="act-row">';
    if (AB.canRoll(S, ctl)) acts += '<button class="act-btn primary" onclick="actRoll()">🎲 掷骰</button>';
    if (AB.canTake(S, ctl)) acts += '<button class="act-btn primary" onclick="actTake()">🦉 取秘密牌</button>';
    if (AB.canStop(S, ctl)) acts += '<button class="act-btn stop" onclick="actStop()">' + (S.state === 'WAIT_DRAW' ? '补牌过场' : '停止（补牌+过场）') + '</button>';
    acts += '</div>';

    let hint = '';
    if (S.state === 'WAIT_GOON') {
      const min = S.lastOp.card >= 0 ? S.lastOp.card : 0;
      hint = '<div class="hint">连击中：下一张需 ≥ <b>' + numOf(min) + '</b>（' + spellOf(min).short + '），或停止。</div>';
    } else if (S.state === 'WAIT_DRAW') {
      /* 巨龙出包要等掷骰才扣 d，血差即真实损失 */
      const pre = S.lastOp && S.lastOp.lastHps;
      const lost = pre ? Math.max(1, pre[S.playerId] - S.hps[S.playerId]) : 1;
      hint = '<div class="hint">失败扣了 ' + lost + ' 血，补牌并过场。</div>';
    } else if (S.state === 'WAIT_DICE') {
      hint = '<div class="hint">点「掷骰」决定效果。</div>';
    } else if (S.state === 'WAIT_SEE') {
      hint = '<div class="hint">猫头鹰：随机取 1 张秘密牌。</div>';
    } else {
      hint = '<div class="hint">轮到你了：报一道法术——它在你手里吗？</div>';
    }

    return grid + acts + hint;
  }

  function roundSummaryPalette() {
    const S = AG.S;
    let rows = '<div class="sum-table">';
    for (let i = 0; i < S.N; i++) {
      const alive = S.hps[i] > 0;
      const gain = S.addScores[i];
      const bonus = S.roundEnd ? S.roundEnd.bonus[i] : 0;
      rows += '<div class="sum-row' + (alive ? '' : ' dead') + '">'
        + '<span class="sum-nm">' + esc(S.names[i]) + '</span>'
        + '<span class="sum-gain">+' + gain + (bonus ? '<i>（秘密+' + bonus + '）</i>' : '') + '</span>'
        + '<span class="sum-tot">共 ' + S.scores[i] + '</span>'
        + '</div>';
    }
    rows += '</div>';
    const remain = settleRemain();
    const sec = Math.ceil(remain / 1000);
    const btn = AG.isHost
      ? '<button class="act-btn primary wide' + (remain > 0 ? ' next-locked' : '') + '" id="nextRoundBtn"'
        + (remain > 0 ? ' disabled' : ' onclick="actNext()"') + '>'
        + (remain > 0 ? '下一轮（' + sec + 's）' : '下一轮 ▶') + '</button>'
      : '<div class="waiting-bar" id="nextRoundWait">'
        + (remain > 0 ? '下一轮将在 ' + sec + 's 后可开始…' : '等待房主开始下一轮…') + '</div>';
    return '<div class="round-sum"><div class="rs-title">第 ' + (S.round + 1) + ' 轮结算</div>' + rows + btn + '</div>';
  }

  /* ---------------- 结算时机：3 秒锁 + 吐司提示 ---------------- */
  const NEXT_WAIT_MS = 3000;
  let settleKey = null, settleAt = 0;
  let settlePopupKey = null, nextTickTimer = null, settlePopupTimer = null;

  function currentSettleKey(S) {
    return S.round + '|' + ((S.roundEnd && S.roundEnd.reason) || 'end');
  }
  function settleRemain() {
    if (settleKey === null) return 0;
    return Math.max(0, NEXT_WAIT_MS - (Date.now() - settleAt));
  }

  function settleReasonText(S) {
    const lo = S.lastOp || {};
    const actor = (lo.playerId >= 0 && S.names[lo.playerId]) ? esc(S.names[lo.playerId]) : '有玩家';
    if (S.roundEnd && S.roundEnd.reason === 'clear') {
      return '<b>' + actor + '</b> 清空了手牌，本轮获胜！';
    }
    if (S.roundEnd && S.roundEnd.reason === 'kill') {
      const dead = [];
      for (let i = 0; i < S.N; i++) {
        if (i !== lo.playerId && S.hps[i] <= 0) dead.push(esc(S.names[i]));
      }
      return '<b>' + actor + '</b> 击杀了 ' + (dead.length ? '<b>' + dead.join('、') + '</b>' : '其他玩家') + '，触发结算！';
    }
    if (S.roundEnd && S.roundEnd.reason === 'self') {
      return '<b>' + actor + '</b> 施法失败，血量归零！';
    }
    return '本轮触发结算！';
  }

  function removeSettleToast() {
    const layer = document.getElementById('toastLayer');
    if (!layer) return;
    const list = layer.querySelectorAll('.settle-toast');
    for (let i = 0; i < list.length; i++) list[i].remove();
  }

  function openSettlePopup(S, key) {
    settlePopupKey = key;
    if (window.__modalLocked) return;
    let layer = document.getElementById('toastLayer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'toastLayer';
      layer.className = 'toast-layer';
      document.body.appendChild(layer);
    }
    removeSettleToast();
    const title = S.finish ? '🏆 本局结束' : '⚔️ 本轮结束';
    const remain = settleRemain();
    const sec = Math.ceil(remain / 1000);
    const note = S.finish
      ? '查看下方最终结果'
      : (remain > 0 ? sec + ' 秒后可进入下一轮' : '可进入下一轮');
    const el = document.createElement('div');
    el.className = 'toast settle-toast';
    el.innerHTML = '<div class="toast-title">' + title + '</div>'
      + '<div class="toast-body">' + settleReasonText(S) + '</div>'
      + '<div class="toast-note">' + note + '</div>';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3200);
  }

  function syncSettlement() {
    const S = AG.S;
    if (S && S.state === 'WAIT_SHUFFLE') {
      const key = currentSettleKey(S);
      if (settleKey !== key) {
        settleKey = key;
        settleAt = Date.now();
        settlePopupKey = null;
        if (settlePopupTimer) { clearTimeout(settlePopupTimer); settlePopupTimer = null; }
        removeSettleToast();
      }
    } else {
      settleKey = null; settleAt = 0; settlePopupKey = null;
      if (settlePopupTimer) { clearTimeout(settlePopupTimer); settlePopupTimer = null; }
      removeSettleToast();
    }
  }

  /* 等最后一次技能动效播完再弹窗，避免遮住血量归零/击杀画面 */
  function scheduleSettlePopup(fxMs) {
    const S = AG.S;
    if (!S || S.state !== 'WAIT_SHUFFLE') return;
    const key = currentSettleKey(S);
    if (settlePopupKey === key) return;
    settlePopupKey = key;
    if (settlePopupTimer) { clearTimeout(settlePopupTimer); settlePopupTimer = null; }
    if (!(fxMs > 0)) { openSettlePopup(S, key); return; }
    settlePopupTimer = setTimeout(function () {
      settlePopupTimer = null;
      if (!AG.S || AG.S.state !== 'WAIT_SHUFFLE' || currentSettleKey(AG.S) !== key) return;
      openSettlePopup(AG.S, key);
    }, fxMs);
  }

  function tickNextRound() {
    const btn = document.getElementById('nextRoundBtn');
    const wait = document.getElementById('nextRoundWait');
    const remain = settleRemain();
    if (remain <= 0) {
      if (nextTickTimer) { clearInterval(nextTickTimer); nextTickTimer = null; }
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('next-locked');
        btn.textContent = '下一轮 ▶';
        btn.onclick = actNext;
      }
      if (wait) wait.textContent = '等待房主开始下一轮…';
      return;
    }
    const sec = Math.ceil(remain / 1000);
    if (btn) btn.textContent = '下一轮（' + sec + 's）';
    if (wait) wait.textContent = '下一轮将在 ' + sec + 's 后可开始…';
  }

  function startNextCountdown() {
    if (nextTickTimer) { clearInterval(nextTickTimer); nextTickTimer = null; }
    tickNextRound();
    if (settleRemain() > 0) nextTickTimer = setInterval(tickNextRound, 200);
  }
  function stopNextCountdown() {
    if (nextTickTimer) { clearInterval(nextTickTimer); nextTickTimer = null; }
  }

  function finishPalette() {
    const S = AG.S;
    const names = S.winners.map(function (i) { return esc(S.names[i]); }).join('、');
    let rows = '<div class="sum-table">';
    for (let i = 0; i < S.N; i++) {
      const win = S.winners.indexOf(i) >= 0;
      rows += '<div class="sum-row' + (win ? ' win' : '') + '"><span class="sum-nm">' + esc(S.names[i]) + '</span>'
        + '<span class="sum-tot">' + S.scores[i] + ' 分</span></div>';
    }
    rows += '</div>';
    const acts = AG.isHost
      ? '<button class="act-btn primary wide" onclick="startOnlineGame()">🔄 再来一局</button>'
      : '<div class="waiting-bar">⏳ 等待房主操作…</div>';
    return '<div class="round-sum finish"><div class="rs-title">🏆 ' + names + ' 获胜！</div>'
      + rows + acts + '<button class="act-btn stop wide" onclick="exitOnlineRoom()">返回大厅</button></div>';
  }

  /* ---------------- 主渲染 ---------------- */
  let lastShown = null;

  function render() {
    if (!AG.S) return;
    const stage = document.getElementById('stage');
    if (!stage) return;
    const prev = lastShown;
    syncSettlement();
    document.getElementById('palette').innerHTML = paletteHtml();
    /* 施法台高度随状态变化，量完它再缩放舞台，否则会按旧的 wrap 高度算出过大的 k */
    fitStage();
    if (AG.S.state === 'WAIT_SHUFFLE' && !AG.S.finish) startNextCountdown();
    else stopNextCountdown();
    const bounds = stageBounds();

    let html = '<div class="table-oval"></div>' + centerHtml();
    for (let i = 0; i < AG.S.N; i++) html += seatHtml(i, bounds);
    html += myHandHtml();
    /* 重建舞台时保留正在播放的特效层与粒子画布，否则远端状态更新后的
       补充渲染会把刚创建的火球/抓痕/飘字一起清掉 */
    const keepFx = [];
    for (let n = stage.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1 && (n.classList.contains('fx-layer') || n.id === 'motes')) keepFx.push(n);
    }
    stage.innerHTML = html;
    for (let i = 0; i < keepFx.length; i++) stage.appendChild(keepFx[i]);
    fitStage();
    if (window.AGFX) AGFX.attach(stage);
    lastShown = AG.S;
    let fxMs = 0;
    if (prev && prev !== AG.S) fxMs = playFx(prev, AG.S) || 0;
    scheduleSettlePopup(fxMs);

    const exitBtn = document.getElementById('exitBtn');
    if (exitBtn) exitBtn.style.display = (window.__onlineActive ? 'inline-flex' : 'none');
    updateLogBar();
  }

  /* ---------------- 动作 ---------------- */
  function submit(next) {
    if (!next || next === AG.S) { if (window.SFX) SFX.click(); return; }
    AG.S = next;
    render();
    if (typeof window.__onLocalState === 'function') window.__onLocalState(next);
  }

  function fb(before, after) {
    if (!window.SFX) return;
    const lo = after.lastOp || {};
    if (after.state === 'WAIT_SHUFFLE') { SFX.kill(); }
    if (lo.success === 0 && lo.type === 'USE') SFX.fail();
    else if (lo.dice) SFX.dice();
    else if (lo.success) SFX.declare();
  }

  /* ---------------- 施法特效（飞弹 / 命中闪 / 飘字 / 震屏） ---------------- */
  function stateSig(s) {
    const lo = s.lastOp || {};
    /* lastOp 相同不代表没发生新动作：连击同一法术时状态会连续两次保持
       WAIT_GOON + 同样的 lastOp，必须把已用牌数、血量算进签名，否则第 2 次起不出特效。 */
    return [s.round, s.playerId, s.state, s.finish, lo.type, lo.playerId, lo.card, lo.dice, lo.success,
      s.usedCards.length, s.hps.join(','), s.playerSecrets.map(function (a) { return a.length; }).join(',')].join('|');
  }
  function hexRgb(hex) {
    let h = String(hex || '#e8c06a').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [(parseInt(h.substr(0, 2), 16) || 232), (parseInt(h.substr(2, 2), 16) || 192), (parseInt(h.substr(4, 2), 16) || 106)].join(',');
  }
  function playFx(prev, next) {
    if (!window.AGFX || !prev || !next) return 0;
    const lo = next.lastOp || {};
    if (lo.type !== 'USE' && lo.type !== 'DICE') return 0;
    if (stateSig(prev) === stateSig(next)) return 0;
    /* 猫头鹰取秘密只是 WAIT_SEE → WAIT_GOON，不再重放一次施法光效 */
    if (lo.card === AB.OWL && prev.state === 'WAIT_SEE' && next.state === 'WAIT_GOON') return 0;
    /* 巨龙/甜梦声明后先进 WAIT_DICE：伤害/回血要等掷骰才落地，
       此时演出会先跳一次「出包 -1」再在掷骰后重播，故掷骰前不出特效 */
    if (next.state === 'WAIT_DICE') return 0;
    const N = next.N, mySeat = AG.mySeat;
    if (!(lo.playerId >= 0 && lo.playerId < N)) return 0;
    const stage = document.getElementById('stage');
    if (!stage) return 0;
    /* 骰点刚落地（上一拍还没有）：先播 0.8s 骰子翻滚，再结算伤害/回血 */
    const justRolled = !!lo.dice && !(prev.lastOp && prev.lastOp.dice);

    const posOf = function (pid) { return AB.seatPos(((pid - mySeat) % N + N) % N, N); };
    const castP = posOf(lo.playerId);
    const spell = AB.SPELLS[lo.card] || null;
    const color = spell ? spell.color : '#e8c06a';
    const icon = spell ? spell.icon : '✦';
    const rgb = hexRgb(color);
    const layer = document.createElement('div');
    layer.className = 'fx-layer';
    stage.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 2200 + (justRolled && !AGFX.calm ? 800 : 0));

    function floatAt(p, text, cls, dy) {
      const el = document.createElement('div');
      el.className = 'fx-float ' + (cls || '');
      el.textContent = text;
      el.style.left = p.x + 'px';
      el.style.top = (p.y - 40 + (dy || 0)) + 'px';
      layer.appendChild(el);
      setTimeout(function () { el.remove(); }, 1150);
    }
    function hitSeat(pid) {
      const el = stage.querySelector('.seat[data-seat="' + pid + '"]');
      if (!el) return;
      el.classList.add('hit');
      setTimeout(function () { el.classList.remove('hit'); }, 560);
    }

    /* 掷骰：0.8s 翻滚动画（数字乱跳 + 骰体抖动），两端都从 state 差异触发 */
    function diceRoll(d) {
      if (AGFX.calm) return;
      stage.classList.add('rolling');
      const el = document.createElement('div');
      el.className = 'fx-dice';
      el.innerHTML = '<span class="fd-ico">🎲</span><span class="fd-num">?</span>';
      layer.appendChild(el);
      const num = el.querySelector('.fd-num');
      let idx = 0;
      const spin = setInterval(function () {
        idx = (idx + 1 + Math.floor(Math.random() * 3)) % 6;
        num.textContent = String(idx + 1);
      }, 70);
      el.animate([
        { transform: 'translate(-50%,-50%) rotate(-16deg) scale(.76)', opacity: 0, offset: 0 },
        { transform: 'translate(-50%,-50%) rotate(11deg) scale(1.04)', opacity: 1, offset: 0.18 },
        { transform: 'translate(-50%,-50%) rotate(-9deg) scale(.97)', opacity: 1, offset: 0.46 },
        { transform: 'translate(-50%,-50%) rotate(6deg) scale(1.03)', opacity: 1, offset: 0.74 },
        { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1, offset: 1 }
      ], { duration: 560, easing: 'linear' }).onfinish = function () {
        clearInterval(spin);
        num.textContent = String(d);
        el.classList.add('landed');
        AGFX.ring(180, 260, { r0: 6, r1: 32, color: '232,192,106', life: 0.38, width: 2, alpha: 0.55 });
        AGFX.emit(180, 258, { kind: 'spark', color: '255,224,150', count: 8, speed: 68, gravity: 46, life: 0.4, size: 1.3 });
        el.animate([
          { transform: 'translate(-50%,-50%) scale(1.34)' },
          { transform: 'translate(-50%,-50%) scale(1)' }
        ], { duration: 220, easing: 'cubic-bezier(.2,1.6,.45,1)' });
      };
      setTimeout(function () {
        stage.classList.remove('rolling');
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out' }).onfinish = function () { el.remove(); };
      }, 780);
    }

    /* 巨龙·全屏炸：中央爆点向全桌扩散，双色闪帧 + 大冲击环 + 火星/余烬/曳光 */
    function dragonBlast() {
      AGFX.flash('160,235,170', 0.2, 200);
      setTimeout(function () { AGFX.flash('255,226,150', 0.14, 160); }, 90);
      AGFX.shake('lg');
      AGFX.ring(180, 300, { r0: 16, r1: 300, color: '140,230,160', life: 0.55, width: 6 });
      setTimeout(function () {
        AGFX.ring(180, 300, { r0: 10, r1: 240, color: '232,192,106', life: 0.6, width: 3, alpha: 0.7 });
      }, 120);
      AGFX.emit(180, 300, { kind: 'spark', color: '170,235,170', count: 34, speed: 250, life: 0.8, gravity: 70, size: 2.0 });
      AGFX.emit(180, 298, { kind: 'ember', color: '232,192,106', count: 18, speed: 170, life: 0.9, gravity: 50, size: 1.8 });
      AGFX.emit(180, 300, { kind: 'streak', color: '255,224,150', count: 12, speed: 330, life: 0.4, size: 1.6 });
      AGFX.emit(180, 302, { kind: 'smoke', color: '70,120,80', count: 5, speed: 40, rise: 22, size: 7, life: 1.0, alpha: 0.18 });
    }

    /* 甜梦回血：三层梦霞绽放 —— 粉环亮起 → 花瓣与梦尘旋转上浮 → 气泡/星屑收尾 */
    function dreamHeal(p) {
      AGFX.ring(p.x, p.y - 6, { r0: 8, r1: 46, color: '240,170,205', life: 0.55, width: 3.5, alpha: 0.8 });
      AGFX.ring(p.x, p.y - 6, { r0: 4, r1: 30, color: '255,214,232', life: 0.42, width: 1.6, alpha: 0.75 });
      AGFX.emit(p.x, p.y - 8, { kind: 'dream', color: '240,170,205', count: 26, speed: 44, rise: 30, life: 1.25, size: 2.1 });
      setTimeout(function () {
        AGFX.emit(p.x, p.y - 6, { kind: 'feather', color: '248,188,214', count: 9, speed: 34, rise: 30, sway: 10, life: 1.3, size: 2.4 });
        AGFX.ring(p.x, p.y - 4, { r0: 10, r1: 58, color: '255,206,228', life: 0.6, width: 2, alpha: 0.5 });
      }, 140);
      setTimeout(function () {
        AGFX.emit(p.x, p.y - 10, { kind: 'bubble', color: '255,190,220', count: 10, speed: 24, rise: 36, life: 1.0, size: 2.6 });
        AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '255,228,242', count: 10, speed: 64, rise: 18, life: 0.7, size: 1.3 });
        AGFX.ring(p.x, p.y - 6, { r0: 6, r1: 26, color: '255,228,242', life: 0.36, width: 1.4, alpha: 0.7 });
      }, 300);
    }

    /* 药水回血：翠金药光 —— 绿环与金环亮起 → 气泡与金花瓣旋转上浮 → 暖白星屑收尾 */
    function potionHeal(p) {
      AGFX.ring(p.x, p.y - 6, { r0: 8, r1: 44, color: '130,220,150', life: 0.55, width: 3.2, alpha: 0.85 });
      AGFX.ring(p.x, p.y - 6, { r0: 3, r1: 24, color: '230,200,120', life: 0.4, width: 1.5, alpha: 0.7 });
      AGFX.emit(p.x, p.y - 10, { kind: 'bubble', color: '130,220,150', count: 14, speed: 40, rise: 28, life: 1.0, size: 3.0 });
      AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '230,200,120', count: 9, speed: 52, rise: 16, life: 0.7, size: 1.35 });
      setTimeout(function () {
        AGFX.emit(p.x, p.y - 8, { kind: 'feather', color: '236,196,120', count: 8, speed: 30, rise: 28, sway: 9, life: 1.2, size: 2.2 });
        AGFX.ring(p.x, p.y - 4, { r0: 10, r1: 52, color: '220,190,110', life: 0.55, width: 2, alpha: 0.5 });
      }, 140);
      setTimeout(function () {
        AGFX.emit(p.x, p.y - 10, { kind: 'bubble', color: '170,230,170', count: 8, speed: 22, rise: 34, life: 0.95, size: 2.4 });
        AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '255,232,176', count: 8, speed: 58, rise: 18, life: 0.65, size: 1.2 });
        AGFX.ring(p.x, p.y - 6, { r0: 5, r1: 22, color: '255,232,176', life: 0.34, width: 1.3, alpha: 0.7 });
      }, 300);
    }

    /* 火球：落点预警 → 三连陨火坠落（前两发近炸，末发正中结算）→ 爆点 + 焦痕 */
    function meteor(p, d, dead, pid) {
      const seat = stage.querySelector('.seat[data-seat="' + pid + '"]');
      AGFX.ring(p.x, p.y - 2, { r0: 8, r1: 30, color: '255,140,70', life: 0.5, width: 2, alpha: 0.5 });
      if (seat) {
        seat.classList.add('warn');
        setTimeout(function () { seat.classList.remove('warn'); }, 900);
      }
      if (window.SFX && SFX.whoosh) SFX.whoosh();

      function smallHit(hx, hy) {
        AGFX.ring(hx, hy, { r0: 6, r1: 54, color: '255,160,70', life: 0.4, width: 3 });
        AGFX.emit(hx, hy, { kind: 'ember', color: '255,140,55', count: 12, speed: 120, gravity: 140, life: 0.7, size: 1.7 });
        AGFX.emit(hx, hy - 2, { kind: 'smoke', color: '95,70,60', count: 3, speed: 20, rise: 10, size: 5.5, life: 0.9, alpha: 0.16 });
        if (window.SFX && SFX.thud) SFX.thud();
      }

      function impact() {
        if (!AGFX.calm) {
          const boom = document.createElement('div');
          boom.className = 'fx-boom';
          boom.style.left = p.x + 'px';
          boom.style.top = (p.y - 12) + 'px';
          layer.appendChild(boom);
          const scorch = document.createElement('div');
          scorch.className = 'fx-scorch';
          scorch.style.left = p.x + 'px';
          scorch.style.top = (p.y + 12) + 'px';
          layer.appendChild(scorch);
          setTimeout(function () { boom.remove(); scorch.remove(); }, 1800);
        }
        AGFX.ring(p.x, p.y - 6, { r0: 8, r1: 88, color: '255,170,80', life: 0.45, width: 5 });
        setTimeout(function () {
          AGFX.ring(p.x, p.y - 6, { r0: 4, r1: 52, color: '255,210,140', life: 0.5, width: 2, alpha: 0.55 });
        }, 70);
        AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '255,232,165', count: 14, speed: 190, gravity: 150, life: 0.55, size: 1.6 });
        AGFX.emit(p.x, p.y - 6, { kind: 'ember', color: '255,140,55', count: 26, speed: 150, gravity: 160, life: 0.9, size: 2.0 });
        AGFX.emit(p.x, p.y - 10, { kind: 'smoke', color: '95,70,60', count: 8, speed: 24, rise: 14, size: 7, life: 1.2, alpha: 0.22 });
        AGFX.flash('255,150,60', 0.13, 180);
        AGFX.shake('lg');
        hitSeat(pid);
        floatAt(p, '-' + d, 'bad');
        if (dead) AGFX.emit(p.x, p.y - 8, { kind: 'ash', color: '255,210,140', count: 12, speed: 80, gravity: 50, life: 1.1, size: 1.5 });
        if (window.SFX) SFX.damage();
      }

      if (AGFX.calm) { impact(); return; }

      /* 三连陨火：前两发偏落（近炸，不飘字），末发正中；靠边座位时偏落收向场内 */
      const edgeRight = p.x > 300, edgeLeft = p.x < 60;
      const shots = [
        { dx: edgeRight ? -44 : (edgeLeft ? 44 : -26), dy: -4, dur: 300, delay: 0, steps: 4, small: true },
        { dx: edgeRight ? -18 : (edgeLeft ? 18 : 24), dy: -2, dur: 320, delay: 80, steps: 4, small: true },
        { dx: 0, dy: 0, dur: 330, delay: 170, steps: 5, small: false }
      ];
      shots.forEach(function (sh) {
        setTimeout(function () { dropOne(p.x + sh.dx, p.y + sh.dy, sh); }, sh.delay);
      });

      function dropOne(hx, hy, sh) {
        const el = document.createElement('div');
        el.className = 'fx-fireball' + (sh.small ? ' sm' : '');
        const sx = Math.max(30, Math.min(330, hx + (Math.random() - 0.5) * 46));
        const sy = -30;
        el.style.left = sx + 'px';
        el.style.top = sy + 'px';
        el.style.setProperty('--tail', (hx >= sx ? -14 : 14) + 'deg');
        layer.appendChild(el);
        const mx = (sx + hx) / 2 + (Math.random() - 0.5) * 28;
        /* 中控点贴近画面顶部：陨火入场即见，不做长时间屏外蓄力 */
        const my = Math.max(18, Math.min(hy - 140, 56));
        const anim = el.animate([
          { left: sx + 'px', top: sy + 'px', transform: 'translate(-50%,-50%) scale(.5)', opacity: 0.85, offset: 0 },
          { left: mx + 'px', top: my + 'px', transform: 'translate(-50%,-50%) scale(.92)', opacity: 1, offset: 0.55 },
          { left: hx + 'px', top: (hy - 8) + 'px', transform: 'translate(-50%,-50%) scale(' + (sh.small ? 1 : 1.18) + ')', opacity: 1, offset: 1 }
        ], { duration: sh.dur, easing: 'cubic-bezier(.3,.12,.7,.55)', fill: 'forwards' });

        /* 沿抛物线采点抛拖尾：余烬 + 薄烟 */
        for (let i = 1; i <= sh.steps; i++) {
          (function (t) {
            setTimeout(function () {
              const u = 1 - t;
              const x = u * u * sx + 2 * u * t * mx + t * t * hx;
              const y = u * u * sy + 2 * u * t * my + t * t * (hy - 8);
              AGFX.emit(x, y, { kind: 'ember', color: '255,150,60', count: 3, speed: 24, gravity: 26, life: 0.55, size: 1.7, alpha: 0.92 });
              AGFX.emit(x, y, { kind: 'smoke', color: '85,64,58', count: 1, speed: 8, rise: 6, life: 0.8, size: 4, alpha: 0.14 });
            }, Math.round(sh.dur * t));
          })(i / (sh.steps + 1));
        }

        anim.onfinish = function () {
          el.remove();
          if (sh.small) smallHit(hx, hy);
          else impact();
        };
      }
    }

    /* 暴风雪·聚霜：冰晶向施法者收束，风雪前一拍吸气 */
    function blizzardGather(cp) {
      AGFX.ring(cp.x, cp.y - 6, { r0: 36, r1: 12, color: '175,228,255', life: 0.34, width: 2.5, alpha: 0.8 });
      AGFX.emit(cp.x, cp.y - 6, { kind: 'ice', color: '215,245,255', count: 12, speed: 64, angle: -Math.PI / 2, spread: 2.2, gravity: -110, life: 0.5, size: 1.7 });
      AGFX.emit(cp.x, cp.y - 10, { kind: 'frost', color: '190,235,255', count: 8, speed: 34, angle: -Math.PI / 2, spread: 1.1, rise: 26, life: 0.5, size: 1.5 });
      if (window.SFX && SFX.gust) SFX.gust();
    }

    /* 暴风雪·横扫：雪片与风痕沿「施法者 → 目标」走廊两波铺开，顺风斜落 */
    function blizzardSweep(cp, tp) {
      const dx = tp.x - cp.x, dy = tp.y - cp.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / len, uy = dy / len;
      const nx = -uy, ny = ux;
      const right = dx >= 0;
      const ang = right ? 0.22 : Math.PI - 0.22;
      function wave(n, big) {
        for (let i = 0; i < n; i++) {
          const t = -0.15 + Math.random() * 1.35;
          const off = (Math.random() - 0.5) * 160;
          AGFX.emit(cp.x + ux * len * t + nx * off, cp.y + uy * len * t + ny * off - 20, {
            kind: 'snow', color: '212,241,255', count: 1,
            speed: 170 + Math.random() * 220, angle: ang, spread: 0.5,
            gravity: 30, life: 1.2 + Math.random() * 0.6,
            size: (big ? 1.8 : 1.3) + Math.random() * 1.4,
            alpha: 0.7 + Math.random() * 0.3
          });
        }
        for (let i = 0; i < 8; i++) {
          const t = Math.random() * 1.2;
          const off = (Math.random() - 0.5) * 130;
          AGFX.emit(cp.x + ux * len * t + nx * off, cp.y + uy * len * t + ny * off, {
            kind: 'streak', color: '220,246,255', count: 1,
            speed: 300 + Math.random() * 180, angle: ang, spread: 0.18,
            gravity: 6, life: 0.4 + Math.random() * 0.2,
            size: 1.4 + Math.random() * 0.9, alpha: 0.55
          });
        }
      }
      wave(30, true);
      setTimeout(function () { wave(16, false); }, 200);
      if (!AGFX.calm) {
        const g = document.createElement('div');
        g.className = 'fx-gust' + (right ? '' : ' rev');
        layer.appendChild(g);
        setTimeout(function () { g.remove(); }, 1100);
      }
    }

    /* 暴风雪·命中：寒霜绽放 + 冰壳凝结 + 目标覆霜 */
    function blizzardHit(p, d, dead, pid) {
      AGFX.ring(p.x, p.y - 6, { r0: 12, r1: 72, color: '205,240,255', life: 0.52, width: 4 });
      AGFX.ring(p.x, p.y - 6, { r0: 6, r1: 40, color: '150,205,255', life: 0.7, width: 1.5, alpha: 0.5 });
      AGFX.emit(p.x, p.y - 6, { kind: 'ice', color: '225,248,255', count: 20, speed: 205, gravity: 150, life: 0.65, size: 2.3 });
      AGFX.emit(p.x, p.y - 8, { kind: 'frost', color: '180,230,255', count: 14, speed: 76, gravity: 36, life: 0.72, size: 1.9 });
      AGFX.emit(p.x, p.y - 10, { kind: 'snow', color: '228,247,255', count: 10, speed: 22, gravity: 18, life: 1.2, size: 1.6, alpha: 0.95 });
      AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '236,252,255', count: 10, speed: 90, life: 0.4, gravity: 130, size: 1.4 });
      if (!AGFX.calm) {
        const cold = document.createElement('div');
        cold.className = 'fx-cold';
        cold.style.left = p.x + 'px';
        cold.style.top = (p.y - 10) + 'px';
        layer.appendChild(cold);
        const ice = document.createElement('div');
        ice.className = 'fx-ice';
        ice.style.left = p.x + 'px';
        ice.style.top = (p.y - 14) + 'px';
        layer.appendChild(ice);
        setTimeout(function () { cold.remove(); ice.remove(); }, 1200);
      }
      AGFX.flash('190,232,255', 0.15, 200);
      AGFX.shake('sm');
      const seat = stage.querySelector('.seat[data-seat="' + pid + '"]');
      if (seat) {
        seat.classList.add('frozen');
        setTimeout(function () { seat.classList.remove('frozen'); }, 950);
      }
      hitSeat(pid);
      floatAt(p, '-' + d, 'bad');
      if (dead) AGFX.emit(p.x, p.y - 8, { kind: 'ice', color: '230,250,255', count: 12, speed: 120, gravity: 120, life: 0.9, size: 2.0 });
      if (window.SFX) SFX.damage();
    }

    function runOutcome() {
      const dmg = [], heals = [];
      for (let i = 0; i < N; i++) {
        const d = next.hps[i] - prev.hps[i];
        if (d < 0) dmg.push({ i: i, d: -d });
        else if (d > 0) heals.push({ i: i, d: d });
      }

      /* 出包：哑炮烟雾 + 自伤 */
      if (lo.success === 0) {
        AGFX.emit(castP.x, castP.y - 6, { kind: 'smoke', color: '150,142,170', count: 7, speed: 26, rise: 8, size: 6, life: 0.8 });
        AGFX.emit(castP.x, castP.y - 6, { kind: 'spark', color: '255,120,120', count: 9, speed: 95, life: 0.5, gravity: 140 });
        AGFX.ring(castP.x, castP.y - 6, { r0: 8, r1: 40, color: '255,120,120', life: 0.35 });
        AGFX.shake('sm');
        hitSeat(lo.playerId);
        floatAt(castP, '失败 -' + (dmg.length ? dmg[0].d : 1), 'bad');
        if (window.SFX) SFX.damage();
        return;
      }

      /* 施法者起手光环 */
      AGFX.ring(castP.x, castP.y - 6, { r0: 5, r1: 32, color: rgb, life: 0.32, alpha: 0.55 });
      AGFX.emit(castP.x, castP.y - 6, { kind: 'spark', color: rgb, count: 5, speed: 55, life: 0.45, rise: 8, size: 1.2 });

      const v = lo.card;
      const stagger = v === AB.SNOW ? 380 : 90;
      let shook = false;
      function shakeOnce(kind) { if (!shook) { shook = true; AGFX.shake(kind); } }

      if (v === AB.SNOW) {
        blizzardGather(castP);
        if (dmg.length) blizzardSweep(castP, posOf(dmg[0].i));
      }
      if (v === AB.DRAGON && dmg.length) dragonBlast();

      dmg.forEach(function (h, k) {
        const p = posOf(h.i);
        const dead = next.hps[h.i] <= 0;
        setTimeout(function () {
          if (v === AB.FIRE) { meteor(p, h.d, dead, h.i); return; }
          if (v === AB.LIGHTNING) {
            AGFX.bolt(p.x + (Math.random() - 0.5) * 14, -8, p.x, p.y - 8, { color: '195,228,255', width: 2.3 });
            setTimeout(function () {
              AGFX.bolt(p.x + (Math.random() - 0.5) * 18, -8, p.x + (Math.random() - 0.5) * 10, p.y - 8, { color: '215,240,255', width: 1.5 });
              AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '195,228,255', count: 14, speed: 130, life: 0.55, gravity: 120, size: 1.4 });
            }, 130);
            AGFX.ring(p.x, p.y - 6, { r0: 8, r1: 50, color: '180,220,255', life: 0.45, width: 3 });
            if (k === 0) AGFX.flash('150,205,255', 0.18, 150);
            shakeOnce('lg');
          } else if (v === AB.SNOW) {
            blizzardHit(p, h.d, dead, h.i);
            return;
          } else if (v === AB.DRAGON) {
            AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '125,205,135', count: 20, speed: 140, life: 0.75, gravity: 110, size: 1.9 });
            AGFX.emit(p.x, p.y - 6, { kind: 'smoke', color: '60,120,70', count: 5, speed: 24, rise: 6, size: 5.5, life: 0.95, alpha: 0.2 });
            AGFX.ring(p.x, p.y - 6, { r0: 8, r1: 54, color: '125,205,135', life: 0.45, width: 3 });
            if (k === 0) AGFX.flash('125,205,140', 0.11, 170);
            shakeOnce('lg');
          } else if (v === AB.GHOST) {
            AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '175,145,240', count: 14, speed: 100, life: 0.65, gravity: 60, size: 1.7 });
            AGFX.emit(p.x, p.y - 6, { kind: 'ember', color: '175,145,240', count: 4, speed: 50, angle: -Math.PI / 2, spread: 0.9, rise: 26, life: 0.7, size: 2.2 });
            AGFX.ring(p.x, p.y - 6, { r0: 8, r1: 40, color: '175,145,240', life: 0.42, width: 2.5 });
            AGFX.trail(p, { x: castP.x, y: castP.y }, '175,145,240', 4);
            shakeOnce('sm');
          } else {
            AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: rgb, count: 12, speed: 100, life: 0.6, gravity: 120 });
          }
          hitSeat(h.i);
          floatAt(p, '-' + h.d, 'bad');
          if (dead) {
            AGFX.emit(p.x, p.y - 8, { kind: 'ash', color: '255,210,140', count: 10, speed: 70, life: 1.1, gravity: 40, size: 1.5 });
            shakeOnce('lg');
          }
          if (window.SFX && k === 0) SFX.damage();
        }, k * stagger + (v === AB.SNOW ? 380 : 0));
      });

      heals.forEach(function (h, k) {
        const p = posOf(h.i);
        setTimeout(function () {
          if (v === AB.DREAM || v === AB.POTION) {
            if (v === AB.DREAM) dreamHeal(p);
            else potionHeal(p);
            setTimeout(function () { floatAt(p, '+' + h.d, 'good', -24); }, 140);
          } else {
            AGFX.emit(p.x, p.y - 6, { kind: 'spark', color: '111,227,176', count: 12, speed: 60, rise: 14, life: 0.65, size: 1.4 });
            AGFX.ring(p.x, p.y - 6, { r0: 6, r1: 38, color: '111,227,176', life: 0.44, width: 2.5 });
            floatAt(p, '+' + h.d, 'good', -22);
          }
          if (window.SFX && k === 0) SFX.heal();
        }, k * stagger);
      });

      if (v === AB.DRAGON && dmg.length) {
        for (let s = 0; s < 3; s++) setTimeout(function () {
          const el = document.createElement('div');
          el.className = 'fx-slash';
          el.style.left = '50%';
          el.style.top = (43 + s * 9) + '%';
          el.style.setProperty('--rot', (s === 1 ? -8 : 7) + 'deg');
          el.style.animationDuration = '720ms';
          el.style.width = '330px';
          el.style.height = '4px';
          layer.appendChild(el);
          setTimeout(function () { el.remove(); }, 860);
        }, s * 120);
      }

      if (v === AB.OWL) {
        AGFX.emit(236, 300, { kind: 'feather', color: '130,225,205', count: 12, speed: 55, rise: 20, life: 1.0, size: 2.2 });
        AGFX.ring(236, 304, { r0: 6, r1: 40, color: '130,225,205', life: 0.45 });
      }

      if (!dmg.length && !heals.length) {
        AGFX.emit(castP.x, castP.y - 6, { kind: 'spark', color: rgb, count: 12, speed: 70, life: 0.6, gravity: 90 });
        floatAt(castP, icon + ' ' + (spell ? spell.short : ''), 'spell');
      }
    }

    /* 骰子翻滚先播完（0.8s），伤害/回血/出包再结算 */
    if (justRolled && !AGFX.calm) {
      diceRoll(lo.dice);
      setTimeout(runOutcome, 800);
    } else {
      runOutcome();
    }

    /* 返回本次演出总时长，供结算弹窗等动效播完后再出现 */
    let fxDur = 1300;
    if (lo.success === 0) fxDur = 900;
    else if (lo.card === AB.DRAGON) fxDur = 1500;
    else if (lo.card === AB.FIRE) fxDur = 1700;
    else if (lo.card === AB.SNOW) fxDur = 1750;
    else if (lo.card === AB.LIGHTNING) fxDur = 1150;
    else if (lo.card === AB.GHOST) fxDur = 1250;
    else if (lo.card === AB.DREAM || lo.card === AB.POTION) fxDur = 1500;
    if (justRolled && !AGFX.calm) fxDur += 800;
    if (AGFX.calm) fxDur = Math.min(fxDur, 500);
    return fxDur;
  }

  /* 点击法术 → 先确认。弹窗只讲这道法术的通用效果与公开计数，
     绝不透露“手里有没有”——那是本游戏的核心信息差。 */
  function spellConfirmHtml(v) {
    const S = AG.S, sp = spellOf(v), ctl = controlPid();
    const used = AB.usedCount(S, v), tot = AB.copiesOf(v);
    let combo = '';
    if (S.state === 'WAIT_GOON' && ctl !== null && S.lastOp.playerId === ctl && S.lastOp.card >= 0) {
      combo = ' · 连击本张需 ≥ <b>' + numOf(S.lastOp.card) + '</b>（' + spellOf(S.lastOp.card).short + '）';
    }
    return '<h2>' + sp.icon + ' 第 ' + numOf(v) + ' 号 · ' + sp.name + '</h2>'
      + '<div class="rules-body">'
      + '<p>' + sp.desc + '</p>'
      + '<p style="text-align:center;color:var(--dim);font-size:.78rem">全场已用 '
      + '<b style="color:var(--gold)">' + used + ' / ' + tot + '</b> 张' + combo + '</p>'
      + '</div>'
      + '<div class="act-row">'
      + '<button class="act-btn stop" onclick="closeModal()">取消</button>'
      + '<button class="act-btn primary" onclick="confirmDeclare(' + v + ')">确认施法</button>'
      + '</div>';
  }
  function openSpellConfirm(v) {
    const pid = controlPid(); if (pid === null) return;
    if (!AB.canDeclare(AG.S, pid, v)) return;
    openModal(spellConfirmHtml(v));
  }
  function confirmDeclare(v) {
    closeModal();
    actDeclare(v);
  }

  function actDeclare(v) {
    const pid = controlPid(); if (pid === null) return;
    const before = AG.S;
    const next = AB.declare(AG.S, pid, v);
    if (next === AG.S) { if (window.SFX) SFX.fail(); return; }
    fb(before, next);
    submit(next);
  }
  function actRoll() {
    const pid = controlPid(); if (pid === null) return;
    const next = AB.rollDice(AG.S, pid);
    if (next !== AG.S && window.SFX) SFX.dice();
    submit(next);
  }
  function actTake() {
    const pid = controlPid(); if (pid === null) return;
    const before = (AG.S.playerSecrets[pid] || []).length;
    const next = AB.takeSecret(AG.S, pid);
    if (next !== AG.S) {
      if (window.SFX) SFX.owl();
      const added = (next.playerSecrets[pid] || []).slice(before);
      submit(next);
      if (added.length) {
        flyGemToSeat(pid);
        /* 宝石归位后再翻牌面，避免提示卡住飞行轨迹 */
        setTimeout(function () { revealSecret(added[0]); }, 430);
      }
    }
  }

  /* 取秘密时，一颗发光宝石从中央宝库沿弧线飞到自己座位（轻量归位轨迹） */
  function flyGemToSeat(pid) {
    if (!window.AGFX) return;
    const stage = document.getElementById('stage');
    if (!stage) return;
    const N = AG.S.N;
    const to = AB.seatPos(((pid - AG.mySeat) % N + N) % N, N);
    const from = { x: 236, y: 304 };
    const layer = document.createElement('div');
    layer.className = 'fx-layer';
    stage.appendChild(layer);
    const el = document.createElement('div');
    el.className = 'fx-proj';
    el.textContent = '✦';
    el.style.color = '#8fe6d2';
    el.style.fontSize = '28px';
    el.style.textShadow = '0 0 10px rgba(143,230,210,.95), 0 0 22px rgba(143,230,210,.5)';
    el.style.left = from.x + 'px';
    el.style.top = from.y + 'px';
    layer.appendChild(el);
    AGFX.ring(from.x, from.y, { r0: 6, r1: 34, color: '143,230,210', life: 0.4 });
    AGFX.emit(from.x, from.y - 4, { kind: 'feather', color: '143,230,210', count: 6, speed: 40, rise: 14, life: 0.7, size: 1.8 });
    const mx = (from.x + to.x) / 2 + 26, my = Math.min(from.y, to.y) - 46;
    /* 飞行途中撒下微光，确保能看到宝石的归位轨迹 */
    for (let k = 1; k <= 3; k++) (function (t) {
      setTimeout(function () {
        const u = 1 - t;
        AGFX.emit(u * u * from.x + 2 * u * t * mx + t * t * to.x,
          u * u * from.y + 2 * u * t * my + t * t * (to.y - 4),
          { kind: 'spark', color: '143,230,210', count: 3, speed: 26, life: 0.42, size: 1.4, gravity: 20 });
      }, t * 520);
    })(k / 4);
    const anim = el.animate([
      { left: from.x + 'px', top: from.y + 'px', transform: 'translate(-50%,-50%) scale(.7)', opacity: 0.9 },
      { left: mx + 'px', top: my + 'px', transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: 0.6 },
      { left: to.x + 'px', top: (to.y - 4) + 'px', transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }
    ], { duration: 520, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'forwards' });
    anim.onfinish = function () {
      el.remove();
      AGFX.ring(to.x, to.y - 6, { r0: 5, r1: 26, color: '143,230,210', life: 0.35 });
      AGFX.emit(to.x, to.y - 6, { kind: 'spark', color: '143,230,210', count: 6, speed: 45, life: 0.5, size: 1.2 });
    };
    setTimeout(function () { layer.remove(); }, 1300);
  }

  /* 取到秘密宝石时，给操作者翻一下牌面（仅展示，不影响计分） */
  function revealSecret(cardId) {
    const v = AB.rankOf(cardId), sp = spellOf(v);
    const el = document.createElement('div');
    el.className = 'secret-reveal';
    el.innerHTML = '<span class="sr-title">🦉 秘密 +1</span>'
      + '<span class="gem sr-gem" style="--c:' + sp.color + '"><b class="gv">' + numOf(v) + '</b><span class="gi">' + sp.icon + '</span></span>'
      + '<span class="sr-name">' + sp.name + '</span>';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2200);
  }
  function actStop() {
    const pid = controlPid(); if (pid === null) return;
    const next = AB.stop(AG.S, pid);
    if (next !== AG.S && window.SFX) SFX.click();
    submit(next);
  }
  function actNext() {
    if (!AG.isHost) return;
    if (settleRemain() > 0) { if (window.SFX) SFX.fail(); return; }
    const next = AB.nextRound(AG.S);
    if (next !== AG.S && window.SFX) SFX.settle();
    submit(next);
  }

  /* ---------------- 页面切换 / 弹窗 ---------------- */
  function showLanding() {
    document.getElementById('landing').style.display = 'flex';
    document.getElementById('game').style.display = 'none';
    document.getElementById('online').style.display = 'none';
  }
  function showGame() {
    document.getElementById('landing').style.display = 'none';
    document.getElementById('online').style.display = 'none';
    document.getElementById('game').style.display = 'flex';
    fitStage();
  }
  function openModal(html) {
    const m = document.getElementById('modalOverlay'), c = document.getElementById('modalContent');
    c.innerHTML = html; m.classList.add('show');
  }
  function closeModal() {
    document.getElementById('modalOverlay').classList.remove('show');
  }
  /* 自己的秘密宝石牌面（点击座位上的 🦉 计数查看） */
  function showSecrets() {
    const S = AG.S; if (!S) return;
    const mine = S.playerSecrets[AG.mySeat] || [];
    let body;
    if (!mine.length) {
      body = '<p style="text-align:center;color:var(--dim)">还没有收集到秘密宝石</p>';
    } else {
      body = '<div class="secret-grid">' + mine.map(function (id) {
        const v = AB.rankOf(id), sp = spellOf(v);
        return '<div class="secret-item" style="--c:' + sp.color + '"><b>' + numOf(v) + '</b><span>' + sp.icon + '</span><i>' + sp.name + '</i></div>';
      }).join('') + '</div>';
    }
    openModal('<h2>🦉 我的秘密宝石</h2>'
      + '<div class="rules-body"><p style="text-align:center;color:var(--dim);font-size:.8rem">秘密宝石只按数量计分，牌面不影响数值。</p>'
      + body + '</div>'
      + '<button class="act-btn primary wide" onclick="closeModal()">知道了</button>');
  }

  function showRules() {
    let rows = '<div class="rules-list">';
    for (let v = 0; v <= 7; v++) {
      const sp = spellOf(v);
      rows += '<div class="rule-row" style="--c:' + sp.color + '"><span class="rr-ico">' + sp.icon + '</span>'
        + '<span class="rr-name">' + numOf(v) + ' · ' + sp.name + '</span>'
        + '<span class="rr-desc">' + sp.desc + '</span></div>';
    }
    rows += '</div>';
    openModal(
      '<h2>出包魔法师 · 规则</h2>'
      + '<div class="rules-body">'
      + '<p><b>目标</b>：多轮累计，<b>先到 8 分</b>者胜。</p>'
      + '<p><b>核心</b>：每人 5 颗符文宝石，<b>别人看得见、你看不见自己的</b>。轮到你必须报一道法术施放——手里真有就成功，没有就<b>施法失败（出包 | trouble）</b>自扣 1 血。</p>'
      + '<p><b>连击</b>：成功后手牌未空，可继续报<b>不低于上一张</b>的法术；也可直接停止施法（补到 5 张并过场）。</p>'
      + '<p><b>回合结束</b>：</p>'
      + '<table class="rules-table">'
      + '<thead><tr><th>触发</th><th>计分</th></tr></thead>'
      + '<tbody>'
      + '<tr><td>有人清空手牌</td><td>无手牌玩家 +3 分、其余玩家 0 分</td></tr>'
      + '<tr><td>有人被击杀</td><td>击杀者 +3 分、其余存活 +1 分</td></tr>'
      + '<tr><td>施法失败至 0 血</td><td>其余存活 +1 分</td></tr>'
      + '</tbody></table>'
      + '<p>🎁 结算时，存活玩家每张秘密宝石 +1 分。</p>'
      + '<p><b>上下家</b>：下家在你的左手边（出牌方向）。</p>'
      + rows
      + '</div>'
      + '<button class="act-btn primary wide" onclick="closeModal()">知道了</button>'
    );
  }

  /* ---------------- 对外 API ---------------- */
  window.ABR = {
    AG: AG,
    render: render,
    setView: function (opts) {
      if (opts.state !== undefined) AG.S = opts.state;
      if (opts.mySeat !== undefined) AG.mySeat = opts.mySeat;
      if (opts.isHost !== undefined) AG.isHost = opts.isHost;
      render();
    },
    applyRemote: function (state) { AG.S = state; render(); },
    showGame: showGame,
    showLanding: showLanding,
    showSecrets: showSecrets,
    showRules: showRules,
    openModal: openModal,
    closeModal: closeModal,
    openLog: openLog,
    flyGemToSeat: flyGemToSeat,
    controlPid: controlPid
  };
  window.openSpellConfirm = openSpellConfirm;
  window.confirmDeclare = confirmDeclare;
  window.actDeclare = actDeclare;
  window.actRoll = actRoll;
  window.actTake = actTake;
  window.actStop = actStop;
  window.actNext = actNext;
  window.closeModal = closeModal;
})();
