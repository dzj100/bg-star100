'use strict';
/* abraca 音效：轻量 WebAudio 合成器（无外部资源） */
(function () {
  let ctx = null, muted = false, master = null;
  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, gain, when) {
    const c = ac(); if (!c || muted) return;
    const t0 = c.currentTime + (when || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.15, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, gain) {
    const c = ac(); if (!c || muted) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(); src.buffer = buf;
    const g = c.createGain(); g.gain.value = gain || 0.2;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }
  const SFX = {
    toggle() {
      muted = !muted;
      const b = document.getElementById('muteBtn');
      if (b) b.textContent = muted ? '🔇' : '🔊';
    },
    unlock() { ac(); },
    click() { tone(520, 0.05, 'square', 0.06); },
    declare() { tone(660, 0.12, 'triangle', 0.16); tone(990, 0.16, 'sine', 0.12, 0.04); },
    fail() { tone(200, 0.28, 'sawtooth', 0.18); noise(0.18, 0.14); },
    dice() { for (let i = 0; i < 4; i++) noise(0.05, 0.08); tone(320, 0.06, 'square', 0.05, 0.12); },
    damage() { noise(0.16, 0.22); tone(140, 0.2, 'sawtooth', 0.16); },
    gust() { noise(0.5, 0.09); tone(240, 0.5, 'sine', 0.05); tone(165, 0.62, 'triangle', 0.05, 0.06); },
    whoosh() { noise(0.3, 0.07); tone(300, 0.3, 'sine', 0.045); },
    thud() { tone(170, 0.13, 'sine', 0.09); noise(0.1, 0.06); },
    heal() { tone(520, 0.1, 'sine', 0.12); tone(780, 0.16, 'sine', 0.12, 0.06); },
    owl() { tone(880, 0.12, 'sine', 0.1); tone(1180, 0.16, 'sine', 0.1, 0.06); },
    kill() { tone(330, 0.5, 'sawtooth', 0.2); tone(220, 0.6, 'triangle', 0.16, 0.05); noise(0.4, 0.16); },
    settle() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'sine', 0.12, i * 0.1)); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, i * 0.12)); }
  };
  window.SFX = SFX;
})();
