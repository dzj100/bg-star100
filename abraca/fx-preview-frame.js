'use strict';
/* fx-preview-frame.js —— 预览帧：真实引擎 + 真实 render.js/fx.js
   URL 参数：view=actor（施法者本机）| watcher（旁观者设备），n=3|4|5
   父页面调用 window.__fxPlay(v) 播放 0..7 号法术。 */
(function () {
  const q = new URLSearchParams(location.search);
  const VIEW = q.get('view') === 'watcher' ? 'watcher' : 'actor';
  const NAMES = ['阿星', '贝拉', '咔咔', '迪迪', '俄俄'];
  const CASTER = 0;
  let N = clampN(parseInt(q.get('n'), 10) || 4);
  let gen = 0;
  const timers = [];

  function clampN(n) { return Math.max(3, Math.min(5, n || 4)); }

  function clearTimers() {
    while (timers.length) clearTimeout(timers.pop());
  }
  function later(fn, ms) {
    const g = gen;
    timers.push(setTimeout(function () { if (g === gen) fn(); }, ms));
  }

  function clearFx() {
    const stage = document.getElementById('stage');
    if (stage) {
      const layers = stage.querySelectorAll('.fx-layer');
      for (let i = 0; i < layers.length; i++) layers[i].remove();
    }
    const wrap = document.getElementById('stageWrap');
    if (wrap) {
      const flashes = wrap.querySelectorAll('.fx-flash');
      for (let i = 0; i < flashes.length; i++) flashes[i].remove();
      wrap.classList.remove('shake-sm', 'shake-lg');
    }
    if (window.AGFX && AGFX.clear) AGFX.clear();
  }

  /* 造一局干净牌面：固定血量让伤害/回血看得见；保证施法者手里有这张法术 */
  function makeState(v) {
    const s = AB.newGame(NAMES.slice(0, N), 20261203 + N * 101 + v * 7);
    for (let i = 0; i < s.N; i++) s.hps[i] = 6;
    if (v === AB.GHOST || v === AB.DREAM || v === AB.POTION) s.hps[CASTER] = 4;

    const hand = s.playerCards[CASTER];
    let has = false;
    for (let i = 0; i < hand.length; i++) if (AB.rankOf(hand[i]) === v) has = true;
    if (!has) {
      const pools = [s.leftCards, s.secretCards];
      for (let i = 0; i < s.N; i++) if (i !== CASTER) pools.push(s.playerCards[i]);
      for (let p = 0; p < pools.length && !has; p++) {
        for (let at = 0; at < pools[p].length; at++) {
          if (AB.rankOf(pools[p][at]) === v) {
            const old = hand[0];
            hand[0] = pools[p][at];
            pools[p][at] = old; /* 交换而非丢弃，保持 36 张守恒 */
            has = true;
            break;
          }
        }
      }
    }
    return s;
  }

  /* 反向牌面：保证施法者手里「没有」这张法术，用于出包演示 */
  function makeNoCardState(v) {
    const s = AB.newGame(NAMES.slice(0, N), 20261203 + N * 101 + v * 7 + 1);
    for (let i = 0; i < s.N; i++) s.hps[i] = 6;
    const hand = s.playerCards[CASTER];
    const pools = [s.leftCards, s.secretCards];
    for (let i = 0; i < s.N; i++) if (i !== CASTER) pools.push(s.playerCards[i]);
    for (let at = 0; at < hand.length; at++) {
      if (AB.rankOf(hand[at]) !== v) continue;
      let done = false;
      for (let p = 0; p < pools.length && !done; p++) {
        for (let k = 0; k < pools[p].length; k++) {
          if (AB.rankOf(pools[p][k]) !== v) {
            const t = hand[at]; hand[at] = pools[p][k]; pools[p][k] = t;
            done = true;
            break;
          }
        }
      }
    }
    return s;
  }

  function show(state) {
    AG.mySeat = VIEW === 'actor' ? CASTER : (CASTER + 1) % N;
    AG.isHost = false;
    AG.S = state;
    window.__onlineActive = false;
    ABR.showGame();
    ABR.render();
  }

  function play(v) {
    const fizzle = v === 8;                 /* 8 = 出包（巨龙失败）演示 */
    const card = fizzle ? AB.DRAGON : v;
    if (!AB || !AB.SPELLS[card]) return;
    gen++;
    clearTimers();
    clearFx();
    if (window.ABR) ABR.closeModal();

    /* 第一阶段：干净盘面（lastOp=NONE，不会触发演出）；出包时反向保证手里没有这张牌 */
    show(fizzle ? makeNoCardState(card) : makeState(card));

    /* 第二阶段：真实引擎推进 → render 触发 playFx（巨龙出包会先掷骰再自扣 d） */
    later(function () {
      const mid = AB.declare(AG.S, CASTER, card);
      if (!mid || mid === AG.S) return;
      show(mid);

      if (mid.state === 'WAIT_DICE' && AB.canRoll(mid, CASTER)) {
        later(function () {
          const rolled = AB.rollDice(AG.S, CASTER);
          if (rolled && rolled !== AG.S) show(rolled);
        }, 720);
      } else if (mid.state === 'WAIT_SEE' && AB.canTake(mid, CASTER)) {
        later(function () {
          const taken = AB.takeSecret(AG.S, CASTER);
          if (!taken || taken === AG.S) return;
          show(taken);
          /* 归位轨迹是取牌者本机特有的演出，旁观者不会看到 */
          if (VIEW === 'actor' && window.ABR.flyGemToSeat) {
            setTimeout(function () { ABR.flyGemToSeat(CASTER); }, 60);
          }
        }, 720);
      }
    }, 140);
  }

  window.__fxPlay = play;
  window.__fxReady = true;

  /* 首屏先呈现一局干净的 4 人（或指定人数）盘面 */
  function boot() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else if (!AG.S) show(makeState(AB.LIGHTNING));
  }
  boot();

  window.addEventListener('pointerdown', function once() {
    if (window.SFX) SFX.unlock();
    window.removeEventListener('pointerdown', once);
  });
})();
