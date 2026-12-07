/* 《女巫的毒药》程序化音效：零音频文件，WebAudio 现场合成。
   无 WebAudio / 未初始化 / 静音时静默降级。 */
'use strict';
(function (root) {
  const SFX = {};

  let ctx = null, master = null, noiseBuf = null, muted = false;
  let lastAt = 0;

  function ensure() {
    if (ctx) return true;
    if (!root) return false;
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) {
      return false;
    }
  }

  function resume() {
    if (!ctx) return;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try { ctx.resume(); } catch (e) {}
    }
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!ensure()) return;
    resume();
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, freq, gain, delay) {
    if (!ensure()) return;
    resume();
    const t0 = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq || 1400, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(200, (freq || 1400) * 0.45), t0 + dur);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  const SOUNDS = {
    tap: function () { tone(880, 0.07, 'sine', 0.12, 1320); },
    flip: function () {
      noise(0.22, 2600, 0.14);
      tone(520, 0.1, 'triangle', 0.1, 740, 0.02);
    },
    coin: function () {
      tone(1318, 0.16, 'sine', 0.13);
      tone(1760, 0.2, 'sine', 0.09, null, 0.05);
    },
    steal: function () {
      tone(900, 0.18, 'triangle', 0.12, 320);
      tone(600, 0.14, 'sine', 0.07, 240, 0.06);
    },
    buy: function () {
      tone(1600, 0.09, 'square', 0.05);
      tone(2100, 0.12, 'sine', 0.08, null, 0.04);
    },
    item: function () {
      [784, 988, 1319].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.09, null, i * 0.055); });
    },
    skill: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.3, 'sine', 0.08, null, i * 0.06); });
    },
    shuffle: function () {
      for (let i = 0; i < 4; i++) noise(0.1, 1800 + i * 250, 0.06, i * 0.05);
    },
    deal: function () {
      for (let i = 0; i < 8; i++) noise(0.06, 2200, 0.045, i * 0.045);
    },
    poison: function () {
      tone(200, 0.6, 'sawtooth', 0.09, 50);
      noise(0.5, 700, 0.1, 0.05);
      tone(90, 0.5, 'sine', 0.12, 40, 0.1);
    },
    save: function () {
      [1046, 1318, 1568].forEach(function (f, i) { tone(f, 0.3, 'sine', 0.1, null, i * 0.07); });
      noise(0.25, 4200, 0.04, 0.02);
    },
    win: function () {
      [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.5, 'triangle', 0.09, null, i * 0.09); });
      noise(0.5, 5200, 0.035, 0.1);
    },
    score: function () {
      [523, 659, 784].forEach(function (f, i) { tone(f, 0.6, 'sine', 0.07, null, i * 0.03); });
    },
    error: function () {
      tone(180, 0.15, 'square', 0.08, 120);
    }
  };

  SFX.init = function () { return ensure(); };
  SFX.play = function (name) {
    if (muted) return;
    const now = Date.now();
    if (now - lastAt < 24) return;
    lastAt = now;
    const fn = SOUNDS[name];
    if (fn) fn();
  };
  SFX.setMuted = function (v) {
    muted = !!v;
    if (master) master.gain.value = muted ? 0 : 0.32;
  };
  SFX.isMuted = function () { return muted; };

  if (root) root.WPSFX = SFX;
})(typeof window !== 'undefined' ? window : null);
