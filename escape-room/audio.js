/**
 * audio.js — 程序化音效 + 背景音乐（Web Audio / HTMLAudioElement）
 * window.ESAudio: unlock() / play(name) / playBgm(url) / stopBgm() / setEnabled(bool) / isEnabled()
 */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var enabled = true;
  try { enabled = localStorage.getItem('escape-room-sound') !== '0'; } catch (e) {}
  var bgm = null, bgmUrl = '', bgmWanted = false;

  function tryPlayBgm() {
    if (!enabled || !bgmWanted || !bgm || !bgm.paused) return;
    try {
      var p = bgm.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function playBgm(url, opts) {
    if (!url) { stopBgm(); return; }
    if (bgm && bgmUrl === url) {
      bgmWanted = true;
      tryPlayBgm();
      return;
    }
    stopBgm();
    bgmUrl = url;
    bgmWanted = true;
    try {
      bgm = new Audio(url);
      bgm.loop = true;
      bgm.preload = 'auto';
      bgm.volume = opts && opts.volume != null ? opts.volume : 0.55;
    } catch (e) {
      bgm = null;
      bgmUrl = '';
      bgmWanted = false;
      return;
    }
    tryPlayBgm();
  }

  function stopBgm() {
    bgmWanted = false;
    if (!bgm) return;
    try {
      bgm.pause();
      bgm.currentTime = 0;
    } catch (e) {}
  }

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.42;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function unlock() {
    var c = ensureCtx();
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    tryPlayBgm();
  }

  function tone(freq, dur, opts) {
    opts = opts || {};
    if (!ctx || !master) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    var vol = opts.vol == null ? 0.5 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  function noise(dur, opts) {
    opts = opts || {};
    if (!ctx || !master) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filt = ctx.createBiquadFilter();
    filt.type = opts.highpass ? 'highpass' : 'lowpass';
    filt.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.freqTo) filt.frequency.exponentialRampToValueAtTime(opts.freqTo, t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(opts.vol == null ? 0.35 : opts.vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  var SOUNDS = {
    click: function () { tone(520, 0.06, { type: 'triangle', vol: 0.18 }); },
    open: function () { tone(360, 0.1, { type: 'sine', vol: 0.2, to: 480 }); },
    close: function () { tone(420, 0.09, { type: 'sine', vol: 0.16, to: 260 }); },
    pickup: function () { tone(660, 0.09, { type: 'triangle', vol: 0.3 }); tone(990, 0.12, { type: 'triangle', vol: 0.24, delay: 0.07 }); },
    gain: function () { tone(523, 0.12, { type: 'sine', vol: 0.3 }); tone(784, 0.16, { type: 'sine', vol: 0.28, delay: 0.1 }); tone(1046, 0.22, { type: 'sine', vol: 0.22, delay: 0.2 }); },
    solve: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, { type: 'triangle', vol: 0.3, delay: i * 0.09 }); }); },
    wrong: function () { tone(180, 0.18, { type: 'sawtooth', vol: 0.22 }); tone(140, 0.24, { type: 'sawtooth', vol: 0.2, delay: 0.12 }); },
    hint: function () { tone(880, 0.1, { type: 'sine', vol: 0.22 }); tone(1174, 0.16, { type: 'sine', vol: 0.18, delay: 0.09 }); },
    ignite: function () { noise(0.35, { freq: 400, freqTo: 1800, highpass: true, vol: 0.3 }); tone(220, 0.3, { type: 'sine', vol: 0.18, to: 440 }); },
    cutscene: function () { tone(196, 1.4, { type: 'sine', vol: 0.24 }); tone(293.7, 1.4, { type: 'sine', vol: 0.14, delay: 0.08 }); noise(1.2, { freq: 240, vol: 0.16 }); },
    ending: function () {
      [261.6, 329.6, 392, 523.3, 659.3].forEach(function (f, i) { tone(f, 1.8, { type: 'sine', vol: 0.22, delay: i * 0.18 }); });
      noise(2.2, { freq: 700, vol: 0.1, delay: 0.3 });
    },
    gong: function () {
      [92, 136, 190, 242, 314, 379].forEach(function (f, i) { tone(f, 2.4 - i * 0.18, { type: 'sine', vol: 0.32 / (1 + i * 0.55), delay: i * 0.006 }); });
      tone(184, 1.6, { type: 'triangle', vol: 0.1, to: 168, delay: 0.02 });
      noise(0.4, { freq: 900, freqTo: 220, vol: 0.26 });
    },
    jinghu: function () {
      tone(523.3, 0.75, { type: 'sawtooth', vol: 0.2, to: 698.5 });
      tone(784, 0.5, { type: 'sawtooth', vol: 0.1, to: 880, delay: 0.4 });
      tone(659.3, 0.6, { type: 'triangle', vol: 0.16, to: 587.3, delay: 0.78 });
      noise(0.9, { freq: 1400, freqTo: 3200, highpass: true, vol: 0.07 });
    },
    gramophone: function () {
      noise(1.3, { freq: 2600, highpass: true, vol: 0.09 });
      noise(1.5, { freq: 420, vol: 0.1, delay: 0.04 });
      [392, 493.9, 587.3, 784].forEach(function (f, i) { tone(f, 1.1, { type: 'triangle', vol: 0.14, delay: 0.08 + i * 0.14 }); });
    },
    paper: function () {
      noise(0.24, { freq: 3600, freqTo: 1500, highpass: true, vol: 0.2 });
      noise(0.18, { freq: 2600, freqTo: 4200, highpass: true, vol: 0.13, delay: 0.13 });
      tone(240, 0.09, { type: 'sine', vol: 0.06, to: 180, delay: 0.05 });
    },
    step: function () { noise(0.05, { freq: 320, vol: 0.06 }); }
  };

  function play(name) {
    if (!enabled) return;
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    var fn = SOUNDS[name];
    if (fn) { try { fn(); } catch (e) {} }
  }

  function setEnabled(v) {
    enabled = !!v;
    try { localStorage.setItem('escape-room-sound', enabled ? '1' : '0'); } catch (e) {}
    if (!enabled && bgm) { try { bgm.pause(); } catch (e) {} }
    else if (enabled) tryPlayBgm();
  }

  /* 首次用户手势后解锁音频 */
  function onGesture() { unlock(); }
  if (typeof document !== 'undefined') {
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, onGesture, { passive: true });
    });
  }

  global.ESAudio = {
    unlock: unlock,
    play: play,
    playBgm: playBgm,
    stopBgm: stopBgm,
    setEnabled: setEnabled,
    isEnabled: function () { return enabled; },
    getBgmInfo: function () {
      return { url: bgmUrl, wanted: bgmWanted, paused: bgm ? bgm.paused : true, currentTime: bgm ? bgm.currentTime : 0, loop: bgm ? !!bgm.loop : false };
    }
  };
})(window);
