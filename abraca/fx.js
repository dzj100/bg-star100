'use strict';
/* abraca/fx.js —— 环境光粒子 + 施法粒子（纯视觉层，不影响引擎状态） */
(function () {
  const W = 360, H = 640;
  const TINTS = [
    { rgb: '232,192,106', core: '#ffe9b0' },
    { rgb: '127,209,193', core: '#d6fff5' },
    { rgb: '183,155,240', core: '#efe4ff' }
  ];
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const LOW = (navigator.hardwareConcurrency || 8) <= 4;
  const SCALE = reduced ? 0 : (LOW ? 0.6 : 1);
  const MAX_PARTS = LOW ? 420 : 700;

  let cv = null, ctx = null, motes = [], parts = [], rings = [], bolts = [], running = false, lastT = 0;

  /* 各类粒子的默认物理参数 */
  const P = {
    spark:  { grav: 150, drag: 0,    life: 0.7, size: 1.4, shape: 'dot' },
    ember:  { grav: 70,  drag: 0.25, life: 0.9, size: 1.6, shape: 'ember' },
    smoke:  { grav: -14, drag: 0.45, life: 1.1, size: 5.5, shape: 'smoke', alpha: 0.25 },
    frost:  { grav: 24,  drag: 0.2,  life: 0.9, size: 1.6, shape: 'diamond' },
    snow:   { grav: 26,  drag: 0.05, life: 1.5, size: 1.5, shape: 'flake', alpha: 0.8 },
    ice:    { grav: 140, drag: 0.18, life: 0.6, size: 2.0, shape: 'shard' },
    streak: { grav: 10,  drag: 0.04, life: 0.5, size: 1.4, shape: 'streak' },
    feather:{ grav: 12,  drag: 0.55, life: 1.0, size: 2.2, shape: 'diamond' },
    dream:  { grav: -24, drag: 0.3,  life: 1.0, size: 1.6, shape: 'dot', sway: 14 },
    bubble: { grav: -30, drag: 0.2,  life: 0.9, size: 3.0, shape: 'bubble' },
    ash:    { grav: 30,  drag: 0.1,  life: 1.2, size: 1.3, shape: 'diamond' },
    soul:   { grav: 0,   drag: 0,    life: 0.7, size: 2.2, shape: 'ember' }
  };

  function makeMote(init) {
    const t = TINTS[(Math.random() * TINTS.length) | 0];
    return {
      x: Math.random() * W,
      y: init ? Math.random() * H : H + 8 + Math.random() * 24,
      r: 0.7 + Math.random() * 1.7,
      sp: 5 + Math.random() * 13,
      ph: Math.random() * Math.PI * 2,
      sw: 4 + Math.random() * 9,
      a: 0.10 + Math.random() * 0.32,
      t: t
    };
  }

  function attach(stage) {
    if (!stage) return;
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = 'motes';
      cv.width = W * 2;
      cv.height = H * 2;
      ctx = cv.getContext('2d');
      ctx.scale(2, 2);
      const n = reduced ? 16 : 44;
      for (let i = 0; i < n; i++) motes.push(makeMote(true));
    }
    if (cv.parentNode !== stage) stage.appendChild(cv);
    if (!running) {
      running = true;
      lastT = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function room() { return parts.length < MAX_PARTS; }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* 兼容旧接口：向四周迸溅火花 */
  function burst(x, y, color, count) {
    emit(x, y, { kind: 'spark', color: color, count: count || 14, speed: 100, gravity: 150, life: 0.6 });
  }

  /* 通用粒子发射器
     opts: kind, color, count, speed, angle, spread, gravity, life, size, rise,
           jitter, drag, sway, wind, shape, alpha */
  function emit(x, y, o) {
    if (reduced) return;
    o = o || {};
    let kind = o.kind || 'spark';
    if (kind === 'soul') kind = 'ember'; /* soul 仅用于 trail() 的归位轨迹 */
    const base = P[kind] || P.spark;
    const n = Math.max(1, Math.round((o.count || 10) * SCALE));
    const rgb = o.color || '232,192,106';
    const speed = o.speed != null ? o.speed : 80;
    const rise = o.rise || 0;
    const life = o.life != null ? o.life : base.life;
    const size = o.size != null ? o.size : base.size;
    const grav = o.gravity != null ? o.gravity : base.grav;
    const drag = o.drag != null ? o.drag : base.drag;
    const sway = o.sway != null ? o.sway : (base.sway || 0);
    const wind = o.wind || 0;
    const shape = o.shape || base.shape || 'dot';
    const alpha = o.alpha != null ? o.alpha : (base.alpha || 0.9);
    const spread = o.spread != null ? o.spread : Math.PI * 2;
    for (let i = 0; i < n; i++) {
      if (!room()) break;
      const ang = o.angle != null ? o.angle + (Math.random() - 0.5) * spread : Math.random() * Math.PI * 2;
      const sp = speed * rnd(0.35, 1.1);
      parts.push({
        kind: kind, shape: shape,
        x: x + (Math.random() - 0.5) * (o.jitter || 0),
        y: y + (Math.random() - 0.5) * (o.jitter || 0),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - rise,
        life: life * rnd(0.65, 1.25), max: life,
        r: size * rnd(0.6, 1.4),
        rgb: rgb, grav: grav, drag: drag, sway: sway, wx: wind,
        ph: Math.random() * Math.PI * 2, alpha: alpha
      });
    }
  }

  /* 扩散圆环 */
  function ring(x, y, o) {
    if (reduced) return;
    o = o || {};
    rings.push({
      x: x, y: y, age: 0,
      r0: o.r0 != null ? o.r0 : 6, r1: o.r1 != null ? o.r1 : 48,
      life: o.life || 0.4, color: o.color || '232,192,106',
      width: o.width || 2, alpha: o.alpha != null ? o.alpha : 0.8
    });
    if (rings.length > 12) rings.shift();
  }

  /* 折线闪电（从 (x0,y0) 劈向 (x1,y1)） */
  function makeBolt(x0, y0, x1, y1, rgb, width) {
    const pts = [{ x: x0, y: y0 }];
    const seg = 7;
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / len, ny = dx / len;
    for (let i = 1; i < seg; i++) {
      const t = i / seg;
      const j = (Math.random() - 0.5) * 16 * (1 - Math.abs(t - 0.5));
      pts.push({ x: x0 + dx * t + nx * j, y: y0 + dy * t + ny * j });
    }
    pts.push({ x: x1, y: y1 });
    return { pts: pts, age: 0, life: 0.26, rgb: rgb, width: width || 1.6 };
  }
  function bolt(x0, y0, x1, y1, o) {
    if (reduced) return;
    o = o || {};
    bolts.push(makeBolt(x0, y0, x1, y1, o.color || '180,220,255', o.width || 1.6));
    if (bolts.length > 8) bolts.shift();
  }

  /* 全屏闪色（短暂，不拦截点击） */
  function flash(rgb, alpha, ms) {
    if (reduced) return;
    const wrap = document.getElementById('stageWrap') || document.body;
    const el = document.createElement('div');
    el.className = 'fx-flash';
    el.style.background = 'rgba(' + (rgb || '232,192,106') + ',' + (alpha != null ? alpha : 0.08) + ')';
    el.style.animationDuration = (ms || 180) + 'ms';
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, (ms || 180) + 80);
  }

  /* 归位轨迹：魂火/宝石从 from 沿弧线飞向 to */
  function trail(from, to, rgb, count) {
    if (reduced) return;
    const n = Math.max(1, Math.round((count || 3) * SCALE));
    for (let i = 0; i < n; i++) {
      if (!room()) break;
      parts.push({
        kind: 'soul', shape: 'ember',
        sx: from.x, sy: from.y, tx: to.x, ty: to.y,
        bw: rnd(-26, 26), age: -i * 0.09, dur: rnd(0.5, 0.68),
        rgb: rgb, r: rnd(1.6, 2.8), alpha: 0.9,
        vx: 0, vy: 0, grav: 0, drag: 0, sway: 0, ph: 0,
        life: 1, max: 1
      });
    }
  }

  function shake(kind) {
    const w = document.getElementById('stageWrap');
    if (!w) return;
    w.classList.remove('shake-sm', 'shake-lg');
    void w.offsetWidth;
    w.classList.add(kind === 'lg' ? 'shake-lg' : 'shake-sm');
    clearTimeout(w.__shakeT);
    w.__shakeT = setTimeout(function () { w.classList.remove('shake-sm', 'shake-lg'); }, 560);
  }

  function drawPart(p, t) {
    const a = Math.max(0, Math.min(1, p.life / p.max)) * p.alpha;
    if (a <= 0.01) return;
    const col = 'rgba(' + p.rgb + ',';
    if (p.shape === 'smoke') {
      ctx.beginPath();
      ctx.fillStyle = col + (a * 0.5).toFixed(3) + ')';
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (p.shape === 'bubble') {
      ctx.beginPath();
      ctx.strokeStyle = col + a.toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }
    if (p.shape === 'flake') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.0012 + p.ph);
      ctx.strokeStyle = col + (a * 0.95).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.6, p.r * 0.3);
      ctx.lineCap = 'round';
      const len = p.r * 2.1;
      for (let i = 0; i < 3; i++) {
        const ang = i * Math.PI / 3;
        const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.fillStyle = col + (a * 0.5).toFixed(3) + ')';
      ctx.arc(0, 0, p.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (p.shape === 'shard') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.002 + p.ph);
      ctx.fillStyle = col + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(-p.r * 1.9, 0);
      ctx.lineTo(0, -p.r * 0.42);
      ctx.lineTo(p.r * 1.9, 0);
      ctx.lineTo(0, p.r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    if (p.shape === 'streak') {
      const vx = p.vx + (p.wx || 0), vy = p.vy;
      const sp = Math.sqrt(vx * vx + vy * vy) || 1;
      const len = Math.min(30, sp * 0.08) * (p.r / 1.4);
      ctx.beginPath();
      ctx.strokeStyle = col + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.6, p.r * 0.5);
      ctx.lineCap = 'round';
      ctx.moveTo(p.x - vx / sp * len, p.y - vy / sp * len);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      return;
    }
    if (p.shape === 'diamond') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.002 + p.ph);
      ctx.fillStyle = col + a.toFixed(3) + ')';
      ctx.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
      ctx.restore();
      return;
    }
    /* dot / ember：ember 带一圈微光 */
    ctx.beginPath();
    ctx.fillStyle = col + a.toFixed(3) + ')';
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    if (p.shape === 'ember') {
      ctx.beginPath();
      ctx.fillStyle = col + (a * 0.16).toFixed(3) + ')';
      ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function update(dt, t) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.kind === 'soul') {
        p.age += dt;
        if (p.age >= p.dur) { parts.splice(i, 1); continue; }
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
      p.x += p.vx * dt + (p.wx || 0) * dt + (p.sway ? Math.sin(t * 0.004 + p.ph) * p.sway * dt : 0);
      p.y += p.vy * dt;
      if (p.shape === 'flake') p.vx += Math.sin(t * 0.002 + p.ph) * 30 * dt;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      if (r.age >= r.life) rings.splice(i, 1);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.age += dt;
      if (b.age >= b.life) bolts.splice(i, 1);
    }
  }

  function draw(t) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const tw = 0.55 + 0.45 * Math.sin(t * 0.0022 + m.ph);
      const a = m.a * tw;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + m.t.rgb + ',' + a.toFixed(3) + ')';
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + m.t.rgb + ',' + (a * 0.18).toFixed(3) + ')';
      ctx.arc(m.x, m.y, m.r * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const k = r.age / r.life;
      const e = 1 - Math.pow(1 - k, 3);
      const rr = r.r0 + (r.r1 - r.r0) * e;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(' + r.color + ',' + (r.alpha * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = r.width * (1 - k) + 0.5;
      ctx.arc(r.x, r.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.kind !== 'soul') { drawPart(p, t); continue; }
      if (p.age < 0) continue;
      const k = p.age / p.dur;
      const mx = (p.sx + p.tx) / 2 + p.bw;
      const my = (p.sy + p.ty) / 2 - 26;
      const u = 1 - k;
      const x = u * u * p.sx + 2 * u * k * mx + k * k * p.tx;
      const y = u * u * p.sy + 2 * u * k * my + k * k * p.ty;
      const a = Math.min(1, k * 3) * (1 - k * 0.4) * p.alpha;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.rgb + ',' + a.toFixed(3) + ')';
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.rgb + ',' + (a * 0.18).toFixed(3) + ')';
      ctx.arc(x, y, p.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i];
      const a = 1 - b.age / b.life;
      const passes = [
        { w: b.width * 3.4, al: 0.12 },
        { w: b.width * 1.7, al: 0.38 },
        { w: b.width * 0.7, al: 0.95 }
      ];
      for (let j = 0; j < passes.length; j++) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(' + b.rgb + ',' + (a * passes[j].al).toFixed(3) + ')';
        ctx.lineWidth = passes[j].w;
        ctx.moveTo(b.pts[0].x, b.pts[0].y);
        for (let q = 1; q < b.pts.length; q++) ctx.lineTo(b.pts[q].x, b.pts[q].y);
        ctx.stroke();
      }
      const end = b.pts[b.pts.length - 1];
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + b.rgb + ',' + (a * 0.7).toFixed(3) + ')';
      ctx.arc(end.x, end.y, 3.2 * a + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function loop(t) {
    if (!cv || !cv.isConnected) { running = false; return; }
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;
    ctx.clearRect(0, 0, W, H);
    if (!document.hidden) {
      update(dt, t);
      draw(t);
    }
    requestAnimationFrame(loop);
  }

  window.AGFX = {
    attach: attach, burst: burst, emit: emit, ring: ring, bolt: bolt,
    flash: flash, trail: trail, shake: shake,
    /* 尊重 prefers-reduced-motion：render 侧据此跳过纯装饰的 DOM 动画 */
    calm: reduced,
    /* 清空所有进行中的粒子/环/闪电（预览页重播用） */
    clear: function () { parts.length = 0; rings.length = 0; bolts.length = 0; },
    stats: function () { return { parts: parts.length, rings: rings.length, bolts: bolts.length }; }
  };
})();
