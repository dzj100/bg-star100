/**
 * scene-kit.js — 程序化场景素材工具箱（window.ESKit）
 * 贴图全部用 Canvas 现场绘制，保证纯静态 / file:// 可用；不依赖外部图片。
 */
(function (global) {
  'use strict';

  var texCache = new Map();
  var currentTHREE = null;
  var kit = null;

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function hexToRgb(hex) {
    var h = String(hex || '#000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function buildKit(T) {
    var K = { THREE: T, texCache: texCache };

    K.tex = function (key, w, h, draw, opts) {
      if (texCache.has(key)) return texCache.get(key);
      var c = makeCanvas(w, h);
      var ctx = c.getContext('2d');
      draw(ctx, w, h);
      var tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace || tex.colorSpace;
      tex.anisotropy = 4;
      if (opts && opts.repeat) {
        tex.wrapS = T.RepeatWrapping;
        tex.wrapT = T.RepeatWrapping;
        tex.repeat.set(opts.repeat[0], opts.repeat[1]);
      }
      texCache.set(key, tex);
      return tex;
    };

    K.std = function (color, opts) {
      opts = opts || {};
      var o = {
        color: color,
        roughness: opts.roughness != null ? opts.roughness : 0.88,
        metalness: opts.metalness != null ? opts.metalness : 0.02
      };
      if (opts.map) o.map = opts.map;
      if (opts.emissive != null) { o.emissive = opts.emissive; o.emissiveIntensity = opts.emissiveIntensity != null ? opts.emissiveIntensity : 0.6; }
      if (opts.transparent) { o.transparent = true; o.opacity = opts.opacity != null ? opts.opacity : 0.6; }
      if (opts.side != null) o.side = opts.side;
      if (opts.depthWrite === false) o.depthWrite = false;
      if (opts.emissiveMap) o.emissiveMap = opts.emissiveMap;
      return new T.MeshStandardMaterial(o);
    };

    K.basic = function (color, opts) {
      opts = opts || {};
      var o = { color: color };
      if (opts.transparent) { o.transparent = true; o.opacity = opts.opacity != null ? opts.opacity : 0.6; }
      if (opts.side != null) o.side = opts.side;
      if (opts.depthWrite === false) o.depthWrite = false;
      if (opts.map) o.map = opts.map;
      return new T.MeshBasicMaterial(o);
    };

    /* ---------- 常用贴图 ---------- */

    K.texLib = {
      floorStone: function () {
        return K.tex('floorStone', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#4b443d'; ctx.fillRect(0, 0, w, h);
          var n = 4, s = w / n;
          for (var y = 0; y < n; y++) {
            for (var x = 0; x < n; x++) {
              var v = 60 + Math.floor(Math.random() * 22);
              ctx.fillStyle = 'rgb(' + (v + 8) + ',' + (v + 2) + ',' + (v - 4) + ')';
              ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
              ctx.strokeStyle = 'rgba(20,14,10,0.5)';
              ctx.strokeRect(x * s + 2, y * s + 2, s - 4, s - 4);
            }
          }
          for (var i = 0; i < 260; i++) {
            ctx.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.12) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 3);
          }
        }, { repeat: [4, 4] });
      },
      floorWood: function () {
        return K.tex('floorWood', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#4a3323'; ctx.fillRect(0, 0, w, h);
          var rows = 6, rh = h / rows;
          for (var r = 0; r < rows; r++) {
            ctx.fillStyle = 'rgb(' + (66 + Math.floor(Math.random() * 18)) + ',' + (44 + Math.floor(Math.random() * 12)) + ',' + (28 + Math.floor(Math.random() * 8)) + ')';
            ctx.fillRect(0, r * rh, w, rh - 2);
            ctx.strokeStyle = 'rgba(20,10,6,0.65)';
            ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(w, r * rh); ctx.stroke();
            ctx.strokeStyle = 'rgba(30,16,8,0.28)';
            for (var g = 0; g < 5; g++) {
              var gy = r * rh + Math.random() * (rh - 2);
              ctx.beginPath(); ctx.moveTo(0, gy); ctx.bezierCurveTo(w * 0.3, gy + 3, w * 0.6, gy - 3, w, gy); ctx.stroke();
            }
            var seam = Math.random() * w;
            ctx.beginPath(); ctx.moveTo(seam, r * rh); ctx.lineTo(seam, r * rh + rh - 2); ctx.stroke();
          }
        }, { repeat: [3, 3] });
      },
      floorRedCarpet: function () {
        return K.tex('floorRedCarpet', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#6e1a16'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 6; ctx.strokeRect(12, 12, w - 24, h - 24);
          ctx.strokeStyle = 'rgba(201,162,74,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(24, 24, w - 48, h - 48);
          for (var y = 40; y < h - 30; y += 44) {
            for (var x = 40; x < w - 30; x += 44) {
              ctx.fillStyle = 'rgba(201,162,74,0.35)';
              ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
            }
          }
        }, { repeat: [2, 2] });
      },
      wallPlaster: function () {
        return K.tex('wallPlaster', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#8a7b68'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 500; i++) {
            ctx.fillStyle = 'rgba(' + (30 + Math.random() * 40) + ',' + (25 + Math.random() * 30) + ',' + (20 + Math.random() * 20) + ',' + (Math.random() * 0.09) + ')';
            ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 18, 0, Math.PI * 2); ctx.fill();
          }
          ctx.strokeStyle = 'rgba(35,25,18,0.35)'; ctx.lineWidth = 1.5;
          for (var c = 0; c < 5; c++) {
            var x = Math.random() * w, y = Math.random() * h;
            ctx.beginPath(); ctx.moveTo(x, y);
            for (var s = 0; s < 4; s++) { x += (Math.random() - 0.5) * 40; y += Math.random() * 30; ctx.lineTo(x, y); }
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(30,20,14,0.35)'; ctx.fillRect(0, h - 26, w, 26);
        }, { repeat: [3, 1] });
      },
      wallRedPaper: function () {
        return K.tex('wallRedPaper', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#651713'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 240; i++) {
            ctx.fillStyle = 'rgba(' + (120 + Math.random() * 50) + ',20,16,' + (Math.random() * 0.16) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 14, 1 + Math.random() * 5);
          }
          ctx.strokeStyle = 'rgba(201,162,74,0.22)'; ctx.lineWidth = 2;
          for (var g = 32; g < w; g += 64) { ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, h); ctx.stroke(); }
          ctx.fillStyle = 'rgba(15,6,4,0.4)'; ctx.fillRect(0, h - 24, w, 24);
        }, { repeat: [3, 1] });
      },
      wallDarkWood: function () {
        return K.tex('wallDarkWood', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#2f2118'; ctx.fillRect(0, 0, w, h);
          for (var x = 0; x < w; x += 32) {
            ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, 0, 2, h);
            ctx.fillStyle = 'rgba(120,84,52,0.08)'; ctx.fillRect(x + 3, 0, 6, h);
          }
          for (var i = 0; i < 120; i++) {
            ctx.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.2 + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 6 + Math.random() * 30);
          }
        }, { repeat: [3, 1] });
      },
      wood: function () {
        return K.tex('wood', 128, 128, function (ctx, w, h) {
          ctx.fillStyle = '#5a3f2a'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 26; i++) {
            ctx.strokeStyle = 'rgba(' + (30 + Math.random() * 30) + ',18,10,' + (0.15 + Math.random() * 0.25) + ')';
            ctx.lineWidth = 1 + Math.random() * 2;
            var y = Math.random() * h;
            ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 10, w * 0.7, y + (Math.random() - 0.5) * 10, w, y); ctx.stroke();
          }
        });
      },
      redWood: function () {
        return K.tex('redWood', 128, 128, function (ctx, w, h) {
          ctx.fillStyle = '#6f1f18'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 26; i++) {
            ctx.strokeStyle = 'rgba(30,6,4,' + (0.15 + Math.random() * 0.25) + ')';
            ctx.lineWidth = 1 + Math.random() * 2;
            var y = Math.random() * h;
            ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 8, w * 0.7, y + (Math.random() - 0.5) * 8, w, y); ctx.stroke();
          }
        });
      },
      paper: function () {
        return K.tex('paper', 128, 128, function (ctx, w, h) {
          ctx.fillStyle = '#eadfc8'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 300; i++) {
            ctx.fillStyle = 'rgba(' + (120 + Math.random() * 40) + ',' + (100 + Math.random() * 30) + ',70,' + (Math.random() * 0.12) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 8, 1);
          }
        });
      },
      redPaper: function () {
        return K.tex('redPaper', 128, 128, function (ctx, w, h) {
          ctx.fillStyle = '#a5231d'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 220; i++) {
            ctx.fillStyle = 'rgba(' + (200 + Math.random() * 40) + ',' + (60 + Math.random() * 30) + ',40,' + (Math.random() * 0.12) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1);
          }
        });
      },
      paperFace: function () {
        return K.tex('paperFace', 128, 128, function (ctx, w, h) {
          ctx.fillStyle = '#f1e6d0'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 160; i++) {
            ctx.fillStyle = 'rgba(150,130,100,' + Math.random() * 0.1 + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1);
          }
          ctx.fillStyle = 'rgba(190,60,50,0.45)';
          ctx.beginPath(); ctx.arc(w * 0.32, h * 0.58, w * 0.07, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(w * 0.68, h * 0.58, w * 0.07, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(180,40,36,0.75)';
          ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.74, w * 0.05, h * 0.03, 0, 0, Math.PI * 2); ctx.fill();
        });
      },

      /* ---------- 科幻都市贴图（第二章） ---------- */
      floorMetalGrid: function () {
        return K.tex('floorMetalGrid', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#4c5f74'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 400; i++) {
            var v = 64 + Math.random() * 38;
            ctx.fillStyle = 'rgba(' + v + ',' + (v + 8) + ',' + (v + 18) + ',' + (0.25 + Math.random() * 0.4) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 4);
          }
          ctx.strokeStyle = 'rgba(52,66,84,0.9)'; ctx.lineWidth = 2;
          var n = 4, s = w / n;
          for (var g = 0; g <= n; g++) {
            ctx.beginPath(); ctx.moveTo(g * s, 0); ctx.lineTo(g * s, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, g * s); ctx.lineTo(w, g * s); ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(60,224,200,0.22)'; ctx.lineWidth = 1;
          for (var q = 0; q <= n; q++) {
            ctx.beginPath(); ctx.moveTo(q * s + s / 2, 0); ctx.lineTo(q * s + s / 2, h); ctx.stroke();
          }
        }, { repeat: [4, 4] });
      },
      wallPanel: function () {
        return K.tex('wallPanel', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#44536a'; ctx.fillRect(0, 0, w, h);
          for (var x = 0; x < w; x += 64) {
            for (var y = 0; y < h; y += 42) {
              var v = 60 + (x + y) % 18;
              ctx.fillStyle = 'rgb(' + v + ',' + (v + 9) + ',' + (v + 20) + ')';
              ctx.fillRect(x + 2, y + 2, 60, 38);
              ctx.fillStyle = 'rgba(120,150,180,0.10)';
              ctx.fillRect(x + 2, y + 2, 60, 6);
            }
          }
          ctx.strokeStyle = 'rgba(34,44,58,0.9)'; ctx.lineWidth = 3;
          for (var g = 0; g <= w; g += 64) { ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, h); ctx.stroke(); }
          for (var r = 0; r <= h; r += 42) { ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(w, r); ctx.stroke(); }
          ctx.fillStyle = 'rgba(40,224,200,0.10)'; ctx.fillRect(0, h - 6, w, 3);
        }, { repeat: [3, 1] });
      },
      glassFacade: function () {
        return K.tex('glassFacade', 256, 256, function (ctx, w, h) {
          ctx.fillStyle = '#2e4462'; ctx.fillRect(0, 0, w, h);
          for (var i = 0; i < 160; i++) {
            ctx.fillStyle = 'rgba(' + (110 + Math.random() * 90) + ',' + (160 + Math.random() * 80) + ',' + (200 + Math.random() * 55) + ',' + (0.08 + Math.random() * 0.16) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 18, 1 + Math.random() * 2);
          }
          ctx.strokeStyle = 'rgba(30,44,64,0.95)'; ctx.lineWidth = 3;
          for (var x = 0; x <= w; x += 42) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
          for (var y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        }, { repeat: [3, 2] });
      },
      holoScanline: function () {
        return K.tex('holoScanline', 128, 128, function (ctx, w, h) {
          ctx.fillStyle = 'rgba(40,224,200,0.10)'; ctx.fillRect(0, 0, w, h);
          for (var y = 0; y < h; y += 4) {
            ctx.fillStyle = 'rgba(40,224,200,' + (0.10 + Math.random() * 0.16) + ')';
            ctx.fillRect(0, y, w, 1.6);
          }
          for (var i = 0; i < 14; i++) {
            ctx.fillStyle = 'rgba(160,255,240,' + (Math.random() * 0.2) + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 50, 1);
          }
        }, { repeat: [2, 2] });
      }
    };

    /* ---------- 科幻材质 / 全息助手（第二章） ---------- */

    K.emissive = function (color, intensity, opts) {
      opts = opts || {};
      return new T.MeshStandardMaterial({
        color: opts.base != null ? opts.base : 0x020408,
        emissive: color,
        emissiveIntensity: intensity != null ? intensity : 1.2,
        roughness: opts.roughness != null ? opts.roughness : 0.5,
        metalness: opts.metalness != null ? opts.metalness : 0.1
      });
    };

    K.neonStrip = function (w, h, d, color, intensity) {
      return K.box(w, h, d, K.emissive(color, intensity != null ? intensity : 1.4));
    };

    K.holoPanel = function (text, opts) {
      opts = opts || {};
      var w = opts.w || 1.2, h = opts.h || 0.8;
      var color = opts.color != null ? opts.color : 0x28e0c8;
      var tex = K.textTex('holo:' + text, text, {
        w: opts.tw || 256, h: opts.th || 160,
        bg: '#04121a', color: opts.textColor || '#7cf5e2',
        fontSize: opts.fontSize || 40, lineHeight: opts.lineHeight || 48,
        font: opts.font || '"Microsoft YaHei","PingFang SC",sans-serif'
      });
      var mat = new T.MeshBasicMaterial({
        map: tex, transparent: true, opacity: opts.opacity != null ? opts.opacity : 0.82,
        side: T.DoubleSide, depthWrite: false,
        blending: T.AdditiveBlending
      });
      var m = K.plane(w, h, mat);
      var scan = new T.MeshBasicMaterial({
        map: K.texLib.holoScanline(), transparent: true, opacity: 0.5,
        side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending
      });
      var scanPlane = K.plane(w, h, scan);
      scanPlane.position.z = 0.005;
      m.add(scanPlane);
      m.userData.scan = scanPlane;
      return m;
    };

    K.scrollMap = function (tex, speed, axis) {
      return function (t) {
        if (tex && tex.offset) tex.offset[axis || 'y'] = t * (speed || 0.05);
      };
    };

    K.flicker = function (mat, base, amp) {
      return function (t, boost) {
        if (!mat || !mat.emissiveIntensity) return;
        mat.emissiveIntensity = (base != null ? base : 1.0) + Math.sin(t * 7.3) * (amp != null ? amp : 0.12) + Math.sin(t * 23.7) * (amp != null ? amp : 0.12) * 0.4 + (boost || 0);
      };
    };

    K.particles = function (opts) {
      opts = opts || {};
      var n = opts.count || 120;
      var area = opts.area || { x: 0, z: 0, y: 1.4, w: 10, d: 10, h: 2.4 };
      var pos = new Float32Array(n * 3);
      var spd = new Float32Array(n);
      var mode = opts.mode || 'dust';
      for (var i = 0; i < n; i++) {
        pos[i * 3] = area.x + (Math.random() - 0.5) * area.w;
        pos[i * 3 + 1] = 0.1 + Math.random() * area.h;
        pos[i * 3 + 2] = area.z + (Math.random() - 0.5) * area.d;
        spd[i] = mode === 'rain' ? (2.2 + Math.random() * 3.0) : mode === 'mist' ? (0.05 + Math.random() * 0.12) : (0.08 + Math.random() * 0.22);
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      var mat = new T.PointsMaterial({
        color: opts.color != null ? opts.color : 0x9fd8ff,
        size: opts.size != null ? opts.size : 0.055,
        transparent: true,
        opacity: opts.opacity != null ? opts.opacity : 0.5,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      var pts = new T.Points(geo, mat);
      pts.userData.update = function (dt) {
        var arr = geo.attributes.position.array;
        for (var j = 0; j < n; j++) {
          if (mode === 'rain') {
            arr[j * 3 + 1] -= spd[j] * dt;
            if (arr[j * 3 + 1] < 0.05) { arr[j * 3 + 1] = area.h; }
          } else if (mode === 'mist') {
            arr[j * 3] += Math.sin(j * 3.1 + arr[j * 3 + 1] * 2.0) * spd[j] * dt;
            arr[j * 3 + 1] += Math.cos(j * 1.7) * spd[j] * dt * 0.4;
            if (arr[j * 3 + 1] > area.h) arr[j * 3 + 1] = 0.1;
          } else {
            arr[j * 3 + 1] += spd[j] * dt * 0.5;
            arr[j * 3] += Math.sin(j * 2.3 + arr[j * 3 + 2]) * spd[j] * dt * 0.4;
            if (arr[j * 3 + 1] > area.h) arr[j * 3 + 1] = 0.1;
          }
        }
        geo.attributes.position.needsUpdate = true;
      };
      return pts;
    };

    /* ---------- 文字贴图 ---------- */

    K.textTex = function (key, text, opts) {
      opts = opts || {};
      return K.tex('txt:' + key, opts.w || 256, opts.h || 256, function (ctx, w, h) {
        ctx.fillStyle = opts.bg || '#eadfc8';
        ctx.fillRect(0, 0, w, h);
        if (opts.paper && opts.paper !== 'plain') {
          for (var i = 0; i < 120; i++) {
            ctx.fillStyle = 'rgba(120,90,60,' + Math.random() * 0.1 + ')';
            ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1);
          }
        }
        if (opts.border) {
          ctx.strokeStyle = opts.border;
          ctx.lineWidth = opts.borderWidth || 6;
          ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
        }
        var color = opts.color || '#2a1a12';
        var font = opts.font || 'serif';
        var bold = opts.bold !== false ? '700 ' : '400 ';
        var lines = Array.isArray(text) ? text : [text];
        if (opts.vertical) {
          var chars = Array.from(lines.join(''));
          var pad = opts.pad != null ? opts.pad : 14;
          var size = Math.min(opts.fontSize || 44, Math.floor((h - pad * 2) / Math.max(1, chars.length)));
          ctx.font = bold + size + 'px ' + font;
          ctx.fillStyle = color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var step = (h - pad * 2) / Math.max(1, chars.length);
          for (var c = 0; c < chars.length; c++) ctx.fillText(chars[c], w / 2, pad + step * (c + 0.5));
        } else {
          var lh = opts.lineHeight || Math.floor(h * 0.8 / lines.length);
          var fs = opts.fontSize || Math.min(Math.floor(h * 0.7 / lines.length), 56);
          ctx.font = bold + fs + 'px ' + font;
          ctx.fillStyle = color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var startY = h / 2 - (lines.length - 1) * lh / 2;
          for (var l = 0; l < lines.length; l++) ctx.fillText(lines[l], w / 2, startY + l * lh);
        }
      });
    };

    /* ---------- 几何辅助（原点在底面中心） ---------- */

    K.box = function (w, h, d, mat) {
      var g = new T.BoxGeometry(w, h, d);
      g.translate(0, h / 2, 0);
      return new T.Mesh(g, mat);
    };
    K.cyl = function (rt, rb, h, mat, seg) {
      var g = new T.CylinderGeometry(rt, rb, h, seg || 16);
      g.translate(0, h / 2, 0);
      return new T.Mesh(g, mat);
    };
    K.sphere = function (r, mat, seg) {
      var g = new T.SphereGeometry(r, seg || 14, Math.max(8, (seg || 14) - 2));
      return new T.Mesh(g, mat);
    };
    K.plane = function (w, h, mat) {
      var g = new T.PlaneGeometry(w, h);
      g.translate(0, h / 2, 0);
      return new T.Mesh(g, mat);
    };
    K.ground = function (w, d, mat) {
      var g = new T.PlaneGeometry(w, d);
      g.rotateX(-Math.PI / 2);
      return new T.Mesh(g, mat);
    };
    K.put = function (parent, mesh, x, y, z, ry) {
      if (x != null) mesh.position.x = x;
      if (y != null) mesh.position.y = y;
      if (z != null) mesh.position.z = z;
      if (ry != null) mesh.rotation.y = ry;
      if (parent) parent.add(mesh);
      return mesh;
    };

    /* ---------- 组合件 ---------- */

    K.blobShadow = function (w, d, opacity) {
      var m = K.ground(w, d, K.basic(0x000000, { transparent: true, opacity: opacity != null ? opacity : 0.3, depthWrite: false }));
      m.position.y = 0.012;
      m.renderOrder = 1;
      return m;
    };

    K.effigy = function (opts) {
      opts = opts || {};
      var h = opts.h || 1.5;
      var g = new T.Group();
      var paperMat = K.std(0xf0e6d2, { map: opts.paperTex || K.texLib.paper(), roughness: 0.95, emissive: 0x1a140e, emissiveIntensity: 0.3 });
      var redMat = K.std(0xb3261e, { map: K.texLib.redPaper(), roughness: 0.85, emissive: 0x2a0504, emissiveIntensity: 0.3 });
      var hairMat = K.std(0x1c1614, { roughness: 0.95 });
      var skinMat = K.std(0xf3ead8, { map: K.texLib.paper(), roughness: 0.9, emissive: 0x1a140e, emissiveIntensity: 0.3 });

      var bodyH = h * 0.62;
      var body = K.cyl(h * 0.085, h * 0.17, bodyH, paperMat, 10);
      body.position.y = 0;
      g.add(body);
      var collar = K.cyl(h * 0.1, h * 0.12, h * 0.07, redMat, 10);
      collar.position.y = bodyH - h * 0.04;
      g.add(collar);
      var headR = h * 0.105;
      var head = K.sphere(headR, opts.faceTex ? K.std(0xffffff, { map: opts.faceTex, roughness: 0.9 }) : skinMat, 12);
      head.position.y = bodyH + headR * 0.95;
      g.add(head);
      var hair = K.sphere(headR * 1.04, hairMat, 12);
      hair.scale.set(1, 0.62, 1);
      hair.position.y = bodyH + headR * 1.32;
      g.add(hair);
      var bun = K.sphere(headR * 0.42, hairMat, 10);
      bun.position.set(0, bodyH + headR * 1.86, -headR * 0.3);
      g.add(bun);
      if (opts.eyes) {
        var eyeMat = K.std(0xb3261e, { emissive: 0x7a0d09, emissiveIntensity: 0.9 });
        var e1 = K.sphere(headR * 0.12, eyeMat, 8);
        e1.position.set(-headR * 0.36, bodyH + headR * 1.02, headR * 0.9);
        g.add(e1);
        var e2 = e1.clone();
        e2.position.x = headR * 0.36;
        g.add(e2);
      }
      if (opts.arms !== false) {
        var armMat = paperMat;
        var a1 = K.cyl(h * 0.035, h * 0.05, bodyH * 0.72, armMat, 8);
        a1.position.set(-h * 0.135, bodyH * 0.28, 0);
        a1.rotation.z = 0.16;
        g.add(a1);
        var a2 = a1.clone();
        a2.position.x = h * 0.135;
        a2.rotation.z = -0.16;
        g.add(a2);
      }
      var sh = K.blobShadow(h * 0.6, h * 0.38, 0.3);
      g.add(sh);
      return g;
    };

    K.candle = function (opts) {
      opts = opts || {};
      var h = opts.h || 0.34;
      var g = new T.Group();
      var body = K.cyl(0.045, 0.055, h, K.std(0xa5231d, { roughness: 0.7, emissive: 0x3a0806, emissiveIntensity: 0.5 }), 10);
      g.add(body);
      var wick = K.cyl(0.006, 0.006, 0.05, K.std(0x1a1210), 6);
      wick.position.y = h;
      g.add(wick);
      var flame = K.sphere(0.07, K.basic(0xffb347, { transparent: true, opacity: 0.95, depthWrite: false }), 10);
      flame.scale.set(0.7, 1.5, 0.7);
      flame.position.y = h + 0.14;
      flame.visible = false;
      g.add(flame);
      var light = new T.PointLight(0xffb060, 0, 7, 1.6);
      light.position.y = h + 0.35;
      g.add(light);
      g.userData.flame = flame;
      g.userData.light = light;
      g.userData.setLit = function (on) {
        flame.visible = !!on;
        light.intensity = on ? (opts.intensity || 2.0) : 0;
      };
      return g;
    };

    K.lantern = function (opts) {
      opts = opts || {};
      var r = opts.r || 0.26;
      var g = new T.Group();
      var mat = K.std(0xb3261e, { roughness: 0.55, emissive: 0x8a1a10, emissiveIntensity: 0.9, map: K.texLib.redPaper() });
      var body = K.sphere(r, mat, 14);
      body.scale.set(1, 0.82, 1);
      body.position.y = r * 0.82;
      g.add(body);
      var capMat = K.std(0x1f1512, { metalness: 0.3, roughness: 0.6 });
      var capT = K.cyl(r * 0.35, r * 0.4, r * 0.16, capMat, 10);
      capT.position.y = r * 1.62;
      g.add(capT);
      var capB = K.cyl(r * 0.4, r * 0.35, r * 0.14, capMat, 10);
      g.add(capB);
      var tassel = K.cyl(0.02, 0.02, r * 0.9, K.std(0xc9a24a, { metalness: 0.3, roughness: 0.6 }), 6);
      tassel.position.y = -r * 0.9;
      g.add(tassel);
      var cord = K.cyl(0.008, 0.008, opts.cord != null ? opts.cord : 0.8, capMat, 5);
      cord.position.y = r * 1.75;
      g.add(cord);
      if (opts.light !== false) {
        var pl = new T.PointLight(0xff6a4a, opts.intensity || 0.9, 6, 1.8);
        pl.position.y = r * 0.9;
        g.add(pl);
      }
      return g;
    };

    K.couplet = function (text, opts) {
      opts = opts || {};
      var w = opts.w || 0.42, h = opts.h || 1.9;
      var mat = K.std(0xffffff, {
        map: K.textTex('couplet:' + text, text, { w: 128, h: 512, bg: opts.bg || '#9c1f19', color: opts.color || '#f0d27a', vertical: true, fontSize: 84, pad: 20, border: '#c9a24a', borderWidth: 4 }),
        roughness: 0.85, emissive: 0x1c0806, emissiveIntensity: 0.4
      });
      var m = K.plane(w, h, mat);
      return m;
    };

    K.tablet = function (name, opts) {
      opts = opts || {};
      var w = opts.w || 0.32, h = opts.h || 0.62;
      var g = new T.Group();
      var woodMat = K.std(0x3a2418, { map: K.texLib.wood(), roughness: 0.8 });
      var base = K.box(w * 1.5, 0.1, w * 0.85, woodMat);
      g.add(base);
      var board = K.box(w, h, 0.06, K.std(0xffffff, {
        map: K.textTex('tablet:' + name, name, { w: 96, h: 256, bg: '#2c1a10', color: '#d9b15a', vertical: true, fontSize: 40, pad: 10, border: '#8a6a2a', borderWidth: 3 }),
        roughness: 0.85, emissive: 0x0c0604, emissiveIntensity: 0.4
      }));
      board.position.y = 0.1;
      g.add(board);
      return g;
    };

    return K;
  }

  global.ESKit = {
    get: function (T) {
      if (!T) T = global.THREE;
      if (!kit || currentTHREE !== T) {
        currentTHREE = T;
        kit = buildKit(T);
      }
      return kit;
    },
    release: function () {
      texCache.forEach(function (t) { if (t && t.dispose) t.dispose(); });
      texCache.clear();
      kit = null;
      currentTHREE = null;
    }
  };
})(window);
