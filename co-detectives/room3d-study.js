/* 合议侦探 · 雨夜书房 3D 场景定义 */
(function (global) {
  'use strict';

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function register(def) {
    global.CD_ROOM3D_ROOMS = global.CD_ROOM3D_ROOMS || {};
    global.CD_ROOM3D_ROOMS[def.id] = def;
  }

  register({
    id: 'study',
    bounds: { minX: -4.6, maxX: 4.6, minZ: -3.8, maxZ: 3.6, height: 3.2 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 2.9, yaw: 0, pitch: -4 },
    fog: { color: 0x120d09, density: 0.022 },
    colliders: [
      { minX: -0.75, maxX: 1.35, minZ: -0.95, maxZ: 0.15 },
      { minX: -0.15, maxX: 0.75, minZ: -1.75, maxZ: -1.1 },
      { minX: -3.65, maxX: -0.85, minZ: -3.8, maxZ: -3.35 },
      { minX: -3.35, maxX: -2.6, minZ: -3.3, maxZ: -2.75 },
      { minX: 0.45, maxX: 2.15, minZ: -3.8, maxZ: -3.45 },
      { minX: 4.05, maxX: 4.6, minZ: 0.0, maxZ: 1.25 },
      { minX: 2.95, maxX: 3.85, minZ: 1.85, maxZ: 2.95 },
      { minX: -2.4, maxX: -0.95, minZ: 0.3, maxZ: 1.2 },
      { minX: 2.75, maxX: 4.25, minZ: 2.95, maxZ: 3.6 },
      { minX: 2.25, maxX: 2.9, minZ: -1.85, maxZ: -1.15 }
    ],
    anchors: {
      'study-body': { x: -1.65, y: 1.0, z: 0.78 },
      'study-hand': { x: -1.22, y: 0.75, z: 1.02 },
      'study-door': { x: -4.46, y: 1.35, z: 1.65 },
      'study-window': { x: 1.3, y: 1.55, z: -3.68 },
      'study-watch': { x: -2.55, y: 0.8, z: 2.25 },
      'study-desk': { x: 0.3, y: 1.26, z: -0.5 },
      'study-fire': { x: 4.4, y: 1.35, z: 0.6 },
      'study-drawer': { x: 1.05, y: 1.18, z: 0.05 },
      'study-books': { x: -2.2, y: 1.62, z: -3.6 }
    },
    build: function (ctx) {
      const T = ctx.THREE;
      const group = new T.Group();

      function canvasTex(w, h, draw) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        draw(g, w, h);
        const t = new T.CanvasTexture(c);
        if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
        return t;
      }

      function box(w, h, d, mat, x, y, z, rx, ry, rz) {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
        group.add(m);
        return m;
      }
      function cyl(rt, rb, h, seg, mat, x, y, z, rx, ry, rz) {
        const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), mat);
        m.position.set(x, y, z);
        if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
        group.add(m);
        return m;
      }
      function plane(w, h, mat, x, y, z, rx, ry, rz) {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
        m.position.set(x, y, z);
        if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
        group.add(m);
        return m;
      }

      /* ---------- 程序化贴图 ---------- */

      const floorTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(101);
        g.fillStyle = '#2e2117';
        g.fillRect(0, 0, w, h);
        const plankH = 64;
        for (let y = 0; y < h; y += plankH) {
          const tone = 0.86 + r() * 0.24;
          g.fillStyle = 'rgb(' + Math.round(54 * tone) + ',' + Math.round(38 * tone) + ',' + Math.round(25 * tone) + ')';
          g.fillRect(0, y, w, plankH - 2);
          g.fillStyle = 'rgba(12,8,5,.55)';
          g.fillRect(0, y + plankH - 2, w, 2);
          const off = (r() * 140) | 0;
          g.fillStyle = 'rgba(10,6,4,.45)';
          g.fillRect(off, y, 2, plankH - 2);
          g.fillRect((off + 256) % w, y, 2, plankH - 2);
          for (let i = 0; i < 12; i++) {
            g.strokeStyle = 'rgba(' + (r() > 0.5 ? '90,62,38' : '16,10,6') + ',' + (0.05 + r() * 0.12).toFixed(3) + ')';
            g.lineWidth = 1;
            const gy = y + 5 + r() * (plankH - 12);
            g.beginPath();
            g.moveTo(r() * w, gy);
            g.bezierCurveTo(r() * w, gy + r() * 4 - 2, r() * w, gy + r() * 4 - 2, r() * w, gy);
            g.stroke();
          }
        }
        for (let i = 0; i < 5; i++) {
          const gr = g.createRadialGradient(r() * w, r() * h, 8, r() * w, r() * h, 120);
          gr.addColorStop(0, 'rgba(8,5,3,.3)');
          gr.addColorStop(1, 'rgba(8,5,3,0)');
          g.fillStyle = gr;
          g.fillRect(0, 0, w, h);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(5, 4.5);

      const wallTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(113);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#3b3326');
        gr.addColorStop(0.52, '#332c21');
        gr.addColorStop(0.53, '#2c1e13');
        gr.addColorStop(1, '#1b120b');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 上半墙：暗纹壁纸 */
        g.strokeStyle = 'rgba(190,150,96,.08)';
        g.lineWidth = 1.5;
        for (let x = 18; x < w; x += 36) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.52); g.stroke();
          for (let y = 20; y < h * 0.5; y += 44) {
            g.beginPath();
            g.ellipse(x + 18, y + 10, 7, 12, 0, 0, Math.PI * 2);
            g.stroke();
          }
        }
        for (let i = 0; i < 220; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,230,190,.025)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        /* 下半墙：木质护墙板 */
        const baseY = h * 0.52;
        g.fillStyle = '#24180f';
        g.fillRect(0, baseY, w, h - baseY);
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, baseY); g.lineTo(w, baseY); g.stroke();
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, baseY); g.lineTo(x, h); g.stroke();
        }
        for (let x = 12; x < w; x += 128) {
          g.strokeStyle = 'rgba(120,82,46,.38)';
          g.lineWidth = 2;
          g.strokeRect(x, baseY + 18, 104, h - baseY - 46);
          g.strokeStyle = 'rgba(0,0,0,.35)';
          g.strokeRect(x + 4, baseY + 22, 96, h - baseY - 54);
        }
        g.fillStyle = 'rgba(14,9,5,.6)';
        g.fillRect(0, h - 22, w, 22);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(3, 1);

      const rugTex = canvasTex(512, 384, function (g, w, h) {
        const r = rng(127);
        g.fillStyle = '#5c3a2b';
        g.fillRect(0, 0, w, h);
        /* 外边框 */
        g.strokeStyle = '#8c6a4a';
        g.lineWidth = 18;
        g.strokeRect(12, 12, w - 24, h - 24);
        g.strokeStyle = '#3f2419';
        g.lineWidth = 5;
        g.strokeRect(26, 26, w - 52, h - 52);
        for (let i = 0; i < 46; i++) {
          const t = i / 46;
          const x = 26 + t * (w - 52);
          g.fillStyle = i % 2 ? '#a8865a' : '#7e3326';
          g.fillRect(x, 13, 8, 12);
          g.fillRect(x, h - 25, 8, 12);
        }
        for (let i = 0; i < 30; i++) {
          const t = i / 30;
          const y = 30 + t * (h - 70);
          g.fillStyle = i % 2 ? '#a8865a' : '#7e3326';
          g.fillRect(13, y, 12, 8);
          g.fillRect(w - 25, y, 12, 8);
        }
        /* 内场花纹 */
        g.save();
        g.translate(w / 2, h / 2);
        g.fillStyle = '#6f4433';
        g.beginPath(); g.ellipse(0, 0, 150, 100, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#b08e60'; g.lineWidth = 4;
        g.beginPath(); g.ellipse(0, 0, 128, 82, 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#4a2a20';
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          g.beginPath();
          g.ellipse(Math.cos(a) * 70, Math.sin(a) * 45, 22, 11, a, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#a9865c';
        g.beginPath(); g.ellipse(0, 0, 34, 22, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#5c2e22';
        g.beginPath(); g.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2); g.fill();
        g.restore();
        for (let i = 0; i < 900; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(230,200,160,.05)' : 'rgba(0,0,0,.14)';
          g.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2);
        }
        /* 四角磨损 */
        const corners = [[0, 0], [w, 0], [0, h], [w, h]];
        corners.forEach(function (p) {
          const gr2 = g.createRadialGradient(p[0], p[1], 4, p[0], p[1], 120);
          gr2.addColorStop(0, 'rgba(12,8,5,.45)');
          gr2.addColorStop(1, 'rgba(12,8,5,0)');
          g.fillStyle = gr2;
          g.fillRect(p[0] - 120, p[1] - 120, 240, 240);
        });
      });

      const trailTex = canvasTex(512, 256, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        const smear = function (cx, cy, rx, ry, a, rot) {
          g.save();
          g.translate(cx, cy);
          g.rotate(rot || 0);
          const gr = g.createRadialGradient(0, 0, 2, 0, 0, Math.max(rx, ry));
          gr.addColorStop(0, 'rgba(74,12,9,' + a + ')');
          gr.addColorStop(0.65, 'rgba(58,9,7,' + (a * 0.72) + ')');
          gr.addColorStop(1, 'rgba(42,6,5,0)');
          g.fillStyle = gr;
          g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        };
        smear(430, 44, 40, 26, 0.82, -0.4);
        smear(360, 70, 54, 28, 0.74, -0.3);
        smear(280, 104, 62, 34, 0.66, -0.24);
        smear(200, 136, 58, 30, 0.58, -0.16);
        smear(128, 168, 46, 24, 0.46, -0.1);
        smear(72, 196, 30, 15, 0.32, -0.08);
        /* 擦蹭细痕 */
        g.strokeStyle = 'rgba(64,10,8,.4)';
        g.lineWidth = 4;
        const r = rng(131);
        for (let i = 0; i < 9; i++) {
          g.beginPath();
          const x = 90 + r() * 360;
          const y = 40 + (1 - x / 512) * 140 + r() * 26;
          g.moveTo(x, y);
          g.lineTo(x - 30 - r() * 30, y + 12 + r() * 12);
          g.stroke();
        }
      });

      const windowTex = canvasTex(384, 512, function (g, w, h) {
        const r = rng(139);
        /* 雨夜外景 */
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#0b1724');
        gr.addColorStop(0.55, '#122233');
        gr.addColorStop(1, '#1b2c2c');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 树影 */
        g.fillStyle = 'rgba(6,14,16,.85)';
        for (let i = 0; i < 12; i++) {
          const x = r() * w;
          const y = h * 0.35 + r() * h * 0.5;
          g.beginPath();
          g.ellipse(x, y, 54 + r() * 80, 70 + r() * 90, 0, 0, Math.PI * 2);
          g.fill();
        }
        /* 远处暖光 */
        const lamp = g.createRadialGradient(w * 0.72, h * 0.68, 2, w * 0.72, h * 0.68, 80);
        lamp.addColorStop(0, 'rgba(255,196,110,.55)');
        lamp.addColorStop(1, 'rgba(255,196,110,0)');
        g.fillStyle = lamp;
        g.fillRect(0, 0, w, h);
        /* 雨丝 */
        g.strokeStyle = 'rgba(170,210,235,.34)';
        g.lineWidth = 1.3;
        for (let i = 0; i < 260; i++) {
          const x = r() * w;
          const y = r() * h;
          const len = 12 + r() * 34;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - len * 0.22, y + len);
          g.stroke();
        }
        /* 水珠 */
        g.fillStyle = 'rgba(190,225,245,.4)';
        for (let i = 0; i < 60; i++) {
          g.beginPath();
          g.arc(r() * w, r() * h, 0.8 + r() * 1.6, 0, Math.PI * 2);
          g.fill();
        }
        /* 窗棂 */
        g.strokeStyle = '#1a120c';
        g.lineWidth = 12;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
        g.moveTo(0, h / 3); g.lineTo(w, h / 3);
        g.moveTo(0, h * 2 / 3); g.lineTo(w, h * 2 / 3);
        g.stroke();
        g.strokeStyle = 'rgba(90,62,38,.6)';
        g.lineWidth = 2;
        g.strokeRect(10, 10, w - 20, h - 20);
      });

      const booksTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(149);
        g.fillStyle = '#1a110a';
        g.fillRect(0, 0, w, h);
        const rows = 6;
        const rowH = h / rows;
        const colors = ['#6a3a2c', '#4c3b2a', '#355044', '#7a5a34', '#583247', '#2f4354', '#8a6a3e', '#4d2a22'];
        for (let row = 0; row < rows; row++) {
          const y = row * rowH;
          g.fillStyle = '#2c1b10';
          g.fillRect(0, y + rowH - 8, w, 8);
          let x = 6;
          while (x < w - 8) {
            const bw = 10 + r() * 16;
            const bh = rowH - 14 - r() * 12;
            g.fillStyle = colors[(r() * colors.length) | 0];
            g.fillRect(x, y + rowH - 8 - bh, bw, bh);
            g.fillStyle = 'rgba(0,0,0,.28)';
            g.fillRect(x + bw - 1.5, y + rowH - 8 - bh, 1.5, bh);
            g.fillStyle = 'rgba(220,190,130,.42)';
            g.fillRect(x + 2, y + rowH - bh + 8, bw - 4, 2);
            g.fillRect(x + 2, y + rowH - 22, bw - 4, 1.5);
            if (r() > 0.55) {
              g.fillStyle = 'rgba(20,12,8,.55)';
              g.fillRect(x, y + rowH - 8 - bh, bw, bh * 0.22);
            }
            x += bw + 1;
          }
        }
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.fillRect(0, 0, 12, h);
        g.fillRect(w - 14, 0, 14, h);
      });

      const doorTex = canvasTex(256, 448, function (g, w, h) {
        g.fillStyle = '#2e1d11';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#160d07';
        g.lineWidth = 8;
        g.strokeRect(6, 6, w - 12, h - 12);
        const panels = [[22, 26, 92, 148], [142, 26, 92, 148], [22, 194, 92, 112], [142, 194, 92, 112], [22, 326, 212, 98]];
        panels.forEach(function (p) {
          g.fillStyle = '#3a2616';
          g.fillRect(p[0], p[1], p[2], p[3]);
          g.strokeStyle = '#140c07';
          g.lineWidth = 4;
          g.strokeRect(p[0], p[1], p[2], p[3]);
          g.strokeStyle = 'rgba(120,84,48,.35)';
          g.lineWidth = 1.5;
          g.strokeRect(p[0] + 5, p[1] + 5, p[2] - 10, p[3] - 10);
        });
        /* 铜锁与钥匙孔 */
        g.fillStyle = '#9c7a3e';
        g.beginPath(); g.arc(212, 232, 13, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#241a10';
        g.beginPath(); g.arc(212, 232, 5, 0, Math.PI * 2); g.fill();
        g.fillRect(210, 232, 4, 14);
        /* 门内挂着的穗子 */
        g.strokeStyle = '#a8864e';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(196, 160); g.lineTo(196, 214); g.stroke();
        g.fillStyle = '#b39258';
        g.beginPath(); g.arc(196, 160, 7, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(190,160,100,.75)';
        for (let i = -4; i <= 4; i++) {
          g.beginPath(); g.moveTo(196, 218); g.lineTo(196 + i * 3, 252); g.stroke();
        }
      });

      const fireTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#170d08';
        g.fillRect(0, 0, w, h);
        /* 砖缝 */
        g.strokeStyle = 'rgba(0,0,0,.45)';
        g.lineWidth = 2;
        for (let y = 0; y < h; y += 24) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = (y / 24) % 2 ? 24 : 0;
          for (let x = off; x < w; x += 48) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 24); g.stroke();
          }
        }
        /* 余烬与火苗 */
        const glow = g.createRadialGradient(w / 2, h * 0.78, 8, w / 2, h * 0.78, 120);
        glow.addColorStop(0, 'rgba(255,150,60,.85)');
        glow.addColorStop(0.5, 'rgba(190,74,26,.5)');
        glow.addColorStop(1, 'rgba(60,22,10,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
        const flame = function (x, base, fw, fh, col) {
          g.fillStyle = col;
          g.beginPath();
          g.moveTo(x, base);
          g.bezierCurveTo(x - fw, base - fh * 0.4, x - fw * 0.4, base - fh * 0.7, x, base - fh);
          g.bezierCurveTo(x + fw * 0.4, base - fh * 0.7, x + fw, base - fh * 0.4, x, base);
          g.fill();
        };
        flame(104, 220, 30, 82, 'rgba(236,118,38,.9)');
        flame(152, 224, 28, 70, 'rgba(246,160,52,.9)');
        flame(128, 228, 36, 96, 'rgba(255,205,96,.82)');
        flame(128, 228, 18, 62, 'rgba(255,244,190,.9)');
        /* 炭块 */
        g.fillStyle = '#24110a';
        for (let i = 0; i < 10; i++) {
          g.beginPath();
          g.ellipse(60 + i * 15, 226 + (i % 3) * 5, 15, 7, i * 0.4, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = 'rgba(255,120,40,.45)';
        for (let i = 0; i < 8; i++) {
          g.beginPath();
          g.ellipse(66 + i * 17, 224 + (i % 2) * 4, 6, 2.5, 0, 0, Math.PI * 2);
          g.fill();
        }
      });

      const paintingTex = canvasTex(192, 240, function (g, w, h) {
        g.fillStyle = '#3a2a1c';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#6a4a2e';
        g.fillRect(12, 12, w - 24, h - 24);
        g.fillStyle = '#28331f';
        g.fillRect(22, 22, w - 44, h - 64);
        /* 山峦 */
        g.fillStyle = '#1b2618';
        g.beginPath();
        g.moveTo(22, h - 42);
        g.lineTo(70, h - 112);
        g.lineTo(112, h - 74);
        g.lineTo(150, h - 126);
        g.lineTo(w - 22, h - 76);
        g.lineTo(w - 22, h - 42);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(200,206,170,.25)';
        g.beginPath();
        g.moveTo(70, h - 112);
        g.lineTo(112, h - 74);
        g.lineTo(96, h - 62);
        g.lineTo(76, h - 84);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(12,10,7,.5)';
        g.fillRect(22, 22, w - 44, h - 64);
        g.fillStyle = '#b39258';
        g.fillRect(12, h - 30, w - 24, 4);
      });

      const booksLedgerTex = canvasTex(256, 192, function (g, w, h) {
        g.fillStyle = '#d9c9a5';
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(120,90,60,.35)';
        for (let y = 26; y < h - 16; y += 14) g.fillRect(20, y, w - 40, 1);
        g.strokeStyle = 'rgba(48,32,20,.55)';
        g.lineWidth = 2;
        const r = rng(157);
        for (let y = 44; y < h - 20; y += 14) {
          let x = 28;
          while (x < w - 36) {
            const len = 6 + r() * 16;
            g.beginPath();
            g.moveTo(x, y);
            g.quadraticCurveTo(x + len / 2, y - 3 - r() * 2, x + len, y);
            g.stroke();
            x += len + 5 + r() * 5;
          }
        }
        g.strokeStyle = 'rgba(40,26,16,.6)';
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
      });

      const noteTex = canvasTex(256, 128, function (g, w, h) {
        g.fillStyle = '#c9b78e';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(90,60,30,.5)';
        g.lineWidth = 3;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#3a2414';
        g.font = 'bold 21px serif';
        g.fillText('密码＝怀表停下的时刻', 18, 48);
        g.font = 'bold 20px serif';
        g.fillText('（时、分）', 70, 84);
        g.fillStyle = 'rgba(140,40,26,.75)';
        g.beginPath(); g.arc(212, 96, 12, 0, Math.PI * 2); g.fill();
      });

      const watchTex = canvasTex(128, 128, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#c9a95c';
        g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#efe6cb';
        g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#3a2a1a';
        g.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          g.beginPath();
          g.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
          g.lineTo(64 + Math.cos(a) * 45, 64 + Math.sin(a) * 45);
          g.stroke();
        }
        /* 8:15 —— 时针指向 8 与 9 之间，分针指向 3 */
        g.strokeStyle = '#1e1610';
        g.lineWidth = 5;
        g.beginPath(); g.moveTo(64, 64); g.lineTo(36, 82); g.stroke();
        g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(64, 64); g.lineTo(100, 64); g.stroke();
        g.fillStyle = '#1e1610';
        g.beginPath(); g.arc(64, 64, 4, 0, Math.PI * 2); g.fill();
        /* 裂纹 */
        g.strokeStyle = 'rgba(30,22,14,.75)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(44, 36); g.lineTo(66, 58); g.lineTo(80, 52); g.lineTo(96, 74);
        g.stroke();
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.08 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.04 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x17100b, roughness: 0.95 });
      const matWainscot = new T.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.78 });
      const matWood = new T.MeshStandardMaterial({ color: 0x3a2515, roughness: 0.62, metalness: 0.12 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x1d120b, roughness: 0.72, metalness: 0.12 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x5c3d25, roughness: 0.66, metalness: 0.08 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb18a48, roughness: 0.38, metalness: 0.82 });
      const matLeather = new T.MeshStandardMaterial({ color: 0x4a2a1d, roughness: 0.78, metalness: 0.04 });
      const matLeatherDark = new T.MeshStandardMaterial({ color: 0x2c1911, roughness: 0.82 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.96 });
      const matClothGold = new T.MeshStandardMaterial({ color: 0x6b5a3a, roughness: 0.9 });
      const matSkin = new T.MeshStandardMaterial({ color: 0xbfa287, roughness: 0.88 });
      const matBrick = new T.MeshStandardMaterial({ color: 0x5c3a2b, roughness: 0.95 });
      const matStone = new T.MeshStandardMaterial({ color: 0x8a8375, roughness: 0.85 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd8c9a6, roughness: 0.92 });
      const matPaperDark = new T.MeshStandardMaterial({ color: 0x9c8a63, roughness: 0.94 });
      const matRug = new T.MeshStandardMaterial({ map: rugTex, roughness: 0.96 });
      const matTrail = new T.MeshBasicMaterial({ map: trailTex, transparent: true, depthWrite: false, toneMapped: false });
      const matWindow = new T.MeshBasicMaterial({ map: windowTex, toneMapped: false });
      const matBooks = new T.MeshStandardMaterial({ map: booksTex, roughness: 0.92 });
      const matDoor = new T.MeshStandardMaterial({ map: doorTex, roughness: 0.76 });
      const matFire = new T.MeshBasicMaterial({ map: fireTex, toneMapped: false });
      const matPainting = new T.MeshStandardMaterial({ map: paintingTex, roughness: 0.86 });
      const matLedger = new T.MeshStandardMaterial({ map: booksLedgerTex, roughness: 0.92 });
      const matNote = new T.MeshBasicMaterial({ map: noteTex, toneMapped: false });
      const matWatch = new T.MeshBasicMaterial({ map: watchTex, transparent: true, toneMapped: false });
      const matKey = new T.MeshStandardMaterial({ color: 0xa9853f, roughness: 0.35, metalness: 0.85 });
      const matFlame = new T.MeshBasicMaterial({ color: 0xffb45a, toneMapped: false });
      const matLampGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matWindowGlow = new T.MeshBasicMaterial({ color: 0x9fc4de, toneMapped: false });

      /* ---------- 房间外壳 ---------- */

      plane(9.2, 7.4, matFloor, 0, 0, -0.1, -Math.PI / 2);
      plane(9.2, 7.4, matCeil, 0, 3.2, -0.1, Math.PI / 2);
      box(9.36, 3.2, 0.16, matWall, 0, 1.6, -3.88);
      box(9.36, 3.2, 0.16, matWall, 0, 1.6, 3.68);
      box(0.16, 3.2, 7.56, matWall, -4.68, 1.6, -0.1);
      box(0.16, 3.2, 7.56, matWall, 4.68, 1.6, -0.1);

      /* 护墙板压条与踢脚线 */
      box(9.08, 0.09, 0.08, matWoodDark, 0, 1.52, -3.78);
      box(9.08, 0.09, 0.08, matWoodDark, 0, 1.52, 3.58);
      box(0.08, 0.09, 7.36, matWoodDark, -4.58, 1.52, -0.1);
      box(0.08, 0.09, 7.36, matWoodDark, 4.58, 1.52, -0.1);
      box(9.0, 0.16, 0.07, matWoodDark, 0, 0.08, -3.77);
      box(9.0, 0.16, 0.07, matWoodDark, 0, 0.08, 3.57);
      box(0.07, 0.16, 7.3, matWoodDark, -4.57, 0.08, -0.1);
      box(0.07, 0.16, 7.3, matWoodDark, 4.57, 0.08, -0.1);

      /* 顶棚木梁 */
      [-2.4, -0.6, 1.2, 2.9].forEach(function (z) {
        box(9.1, 0.16, 0.2, matWoodDark, 0, 3.12, z);
      });

      /* 地毯与血迹 */
      plane(6.8, 4.9, matRug, 0.1, 0.012, 0.75, -Math.PI / 2);
      plane(2.7, 1.35, matTrail, -1.65, 0.02, 0.95, -Math.PI / 2, 0, 0.36);

      /* ---------- 北墙：书架与雨窗 ---------- */

      /* 书架（北墙偏西） */
      const shelfX0 = -3.55;
      const shelfX1 = -0.95;
      const shelfCX = (shelfX0 + shelfX1) / 2;
      const shelfW = shelfX1 - shelfX0;
      box(shelfW, 2.72, 0.46, matWoodDark, shelfCX, 1.36, -3.55);
      plane(shelfW - 0.2, 2.5, matBooks, shelfCX, 1.38, -3.31);
      for (let i = 0; i < 6; i++) {
        box(shelfW - 0.08, 0.055, 0.1, matWood, shelfCX, 0.2 + i * 0.46, -3.29);
      }
      box(0.1, 2.8, 0.54, matWood, shelfX0, 1.4, -3.55);
      box(0.1, 2.8, 0.54, matWood, shelfX1, 1.4, -3.55);
      box(shelfW + 0.24, 0.12, 0.62, matWoodDark, shelfCX, 2.78, -3.53);
      box(shelfW + 0.1, 0.08, 0.1, matWood, shelfCX, 0.08, -3.3);

      /* 书架前小读桌与台灯 */
      box(0.9, 0.06, 0.55, matWoodLight, -2.95, 0.72, -3.0);
      box(0.76, 0.46, 0.4, matWood, -2.95, 0.46, -3.0);
      box(0.05, 0.72, 0.05, matWoodDark, -3.32, 0.36, -2.82);
      box(0.05, 0.72, 0.05, matWoodDark, -2.58, 0.36, -2.82);
      cyl(0.03, 0.09, 0.3, 12, matBrass, -2.92, 0.92, -2.98);
      cyl(0.12, 0.16, 0.16, 16, matLampGlow, -2.92, 1.12, -2.98);
      const booksLamp = new T.PointLight(0xffbe78, 3.2, 4.2, 2);
      booksLamp.position.set(-2.92, 1.22, -2.72);
      group.add(booksLamp);
      box(0.3, 0.05, 0.22, matPaperDark, -3.18, 0.78, -2.95, 0, 0.2);
      box(0.22, 0.04, 0.16, matPaper, -3.17, 0.82, -2.94, 0, -0.12);

      /* 北墙雨窗 */
      const winCX = 1.3;
      box(1.76, 2.06, 0.1, matWoodDark, winCX, 1.68, -3.72);
      plane(1.52, 1.82, matWindow, winCX, 1.68, -3.66);
      box(1.9, 0.12, 0.26, matWood, winCX, 0.66, -3.6);
      box(1.86, 0.1, 0.14, matWoodDark, winCX, 2.74, -3.66);
      /* 窗帘 */
      const curtainMat = new T.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.96 });
      [winCX - 0.92, winCX + 0.92].forEach(function (cx) {
        box(0.34, 2.5, 0.14, curtainMat, cx, 1.58, -3.6);
        box(0.4, 0.5, 0.16, curtainMat, cx, 2.66, -3.58);
        box(0.08, 0.08, 0.05, matBrass, cx, 1.42, -3.51);
      });
      /* 窗台小物 */
      box(0.28, 0.34, 0.22, matStone, winCX + 0.52, 0.9, -3.62);
      cyl(0.1, 0.07, 0.2, 10, matClothGold, winCX + 0.52, 1.14, -3.62);
      box(0.18, 0.26, 0.16, matPaperDark, winCX - 0.5, 0.86, -3.62);
      const windowLight = new T.PointLight(0x86b6d8, 2.4, 5.0, 2);
      windowLight.position.set(winCX, 1.7, -3.1);
      group.add(windowLight);

      /* ---------- 西墙：房门 ---------- */

      box(1.06, 2.24, 0.12, matWoodDark, -4.5, 1.12, 1.65);
      plane(0.94, 2.12, matDoor, -4.43, 1.1, 1.65, 0, Math.PI / 2);
      box(0.2, 0.12, 1.24, matWood, -4.48, 2.28, 1.65);
      box(0.16, 2.3, 0.1, matWood, -4.5, 1.15, 1.16);
      box(0.16, 2.3, 0.1, matWood, -4.5, 1.15, 2.14);
      /* 门边掉落的钥匙 */
      cyl(0.015, 0.015, 0.14, 8, matKey, -4.2, 0.035, 1.92, 0, 0.6, Math.PI / 2);
      cyl(0.05, 0.05, 0.018, 14, matKey, -4.28, 0.03, 1.82, 0, 0, 0);
      /* 门旁壁灯 */
      box(0.08, 0.26, 0.14, matBrass, -4.54, 1.95, 0.92);
      cyl(0.09, 0.12, 0.2, 12, matLampGlow, -4.44, 2.02, 0.92);
      const doorLight = new T.PointLight(0xffb86e, 2.6, 4.5, 2);
      doorLight.position.set(-4.05, 2.05, 0.92);
      group.add(doorLight);

      /* ---------- 东墙：壁炉与火光 ---------- */

      /* 砖砌烟囱与炉体 */
      box(1.34, 2.4, 0.26, matBrick, 4.4, 1.38, 0.6);
      box(1.7, 0.16, 0.42, matStone, 4.34, 1.28, 0.6);
      box(1.86, 0.18, 0.5, matWoodDark, 4.32, 1.36, 0.6);
      box(1.58, 0.1, 0.36, matWood, 4.32, 2.44, 0.6);
      /* 炉膛 */
      plane(1.06, 0.94, matFire, 4.26, 0.68, 0.6, 0, -Math.PI / 2);
      box(1.16, 0.1, 0.14, matWoodDark, 4.25, 0.12, 0.6);
      box(0.18, 0.96, 0.1, matWoodDark, 4.3, 0.62, 0.05);
      box(0.18, 0.96, 0.1, matWoodDark, 4.3, 0.62, 1.15);
      plane(1.02, 0.06, matFlame, 4.24, 0.2, 0.6, 0, -Math.PI / 2);
      /* 炉前石板 */
      box(0.62, 0.04, 1.5, matStone, 4.02, 0.02, 0.6);
      /* 壁炉台摆件：花瓶、相框 */
      cyl(0.07, 0.1, 0.3, 12, matClothGold, 4.28, 1.6, 0.3);
      box(0.1, 0.24, 0.18, matWoodDark, 4.26, 1.6, 0.86, 0, 0.2);
      plane(0.14, 0.18, matPainting, 4.32, 1.6, 0.86, 0, -Math.PI / 2, 0.2);
      const fireLight = new T.PointLight(0xff8a3c, 7.5, 7.5, 2);
      fireLight.position.set(3.7, 0.85, 0.6);
      group.add(fireLight);
      const fireLight2 = new T.PointLight(0xffb264, 3.2, 5.0, 2);
      fireLight2.position.set(4.05, 1.55, 0.6);
      group.add(fireLight2);

      /* ---------- 中央：书桌、椅子与桌面物件 ---------- */

      /* 书桌桌面与桌体 */
      box(2.1, 0.08, 1.1, matWoodLight, 0.3, 0.78, -0.4);
      box(2.0, 0.06, 1.0, matWood, 0.3, 0.72, -0.4);
      box(0.62, 0.62, 0.92, matWood, -0.5, 0.38, -0.4);
      box(0.62, 0.62, 0.92, matWood, 1.1, 0.38, -0.4);
      box(0.42, 0.5, 0.86, matWoodDark, 0.3, 0.42, -0.4);
      /* 中间抽屉与铜拉手（带密码锁） */
      box(0.86, 0.16, 0.06, matWoodLight, 0.3, 0.56, 0.11);
      cyl(0.025, 0.025, 0.12, 10, matBrass, 0.3, 0.56, 0.15, Math.PI / 2);
      /* 右侧抽屉、锁面与便签 */
      box(0.52, 0.16, 0.06, matWoodLight, 1.1, 0.56, 0.11);
      box(0.2, 0.1, 0.03, matBrass, 1.1, 0.56, 0.15);
      const lockNote = plane(0.34, 0.17, matNote, 1.1, 0.78, 0.17, -0.18);
      lockNote.renderOrder = 2;
      /* 左侧抽屉把手 */
      box(0.44, 0.16, 0.06, matWoodLight, -0.5, 0.56, 0.11);
      cyl(0.025, 0.025, 0.12, 10, matBrass, -0.5, 0.56, 0.15, Math.PI / 2);
      /* 桌面：摊开的账册、青铜镇纸、墨水瓶与笔 */
      plane(0.72, 0.5, matLedger, 0.06, 0.83, -0.42, -Math.PI / 2, 0, 0.16);
      box(0.8, 0.02, 0.56, matPaperDark, 0.06, 0.81, -0.42, 0, 0.16);
      /* 青铜镇纸（靠桌面西侧） */
      box(0.26, 0.07, 0.14, matBrass, -0.28, 0.86, -0.58, 0, 0.24);
      box(0.2, 0.03, 0.1, matKey, -0.28, 0.91, -0.58, 0, 0.24);
      /* 墨水瓶与笔 */
      cyl(0.045, 0.055, 0.09, 12, matWoodDark, 0.68, 0.86, -0.68);
      cyl(0.02, 0.02, 0.24, 6, matWoodDark, 0.74, 0.86, -0.55, 0.4, 0, 0.9);
      /* 台灯（玻璃罩煤油灯） */
      cyl(0.13, 0.16, 0.05, 16, matBrass, 0.74, 0.84, -0.16);
      cyl(0.025, 0.03, 0.24, 10, matBrass, 0.74, 0.98, -0.16);
      cyl(0.075, 0.095, 0.24, 14, matLampGlow, 0.74, 1.2, -0.16);
      cyl(0.05, 0.06, 0.07, 10, matBrass, 0.74, 1.34, -0.16);
      const deskLight = new T.PointLight(0xffc17a, 5.5, 5.5, 2);
      deskLight.position.set(0.6, 1.34, -0.12);
      group.add(deskLight);
      /* 桌东侧的另一盏小灯反射 */
      /* 书桌后方的皮椅 */
      box(0.72, 0.1, 0.66, matLeather, 0.3, 0.48, -1.4);
      box(0.72, 0.72, 0.12, matLeatherDark, 0.3, 0.9, -1.66, -0.1, 0, 0);
      box(0.12, 0.5, 0.56, matWoodDark, -0.04, 0.72, -1.42);
      box(0.12, 0.5, 0.56, matWoodDark, 0.64, 0.72, -1.42);
      [[-0.02, -1.68], [0.62, -1.68], [-0.02, -1.16], [0.62, -1.16]].forEach(function (p) {
        cyl(0.035, 0.03, 0.46, 8, matWoodDark, p[0], 0.23, p[1]);
      });
      /* 书桌东侧的扶手椅（面向西侧书桌） */
      box(0.62, 0.1, 0.62, matLeather, 2.55, 0.48, -1.5);
      box(0.14, 0.66, 0.62, matLeatherDark, 2.86, 0.88, -1.5, 0, 0, -0.08);
      box(0.56, 0.5, 0.1, matWoodDark, 2.55, 0.72, -1.82);
      box(0.56, 0.5, 0.1, matWoodDark, 2.55, 0.72, -1.18);
      [[2.3, -1.74], [2.3, -1.26], [2.78, -1.74], [2.78, -1.26]].forEach(function (p) {
        cyl(0.03, 0.028, 0.46, 8, matWoodDark, p[0], 0.23, p[1]);
      });

      /* ---------- 西南侧：倒地遗体、手与怀表 ---------- */

      /* 地毯上的血泊 */
      const pool = new T.Mesh(
        new T.CircleGeometry(0.52, 24),
        new T.MeshStandardMaterial({ color: 0x3f0b09, roughness: 0.32, metalness: 0.12, transparent: true, opacity: 0.82 })
      );
      pool.position.set(-2.12, 0.022, 0.62);
      pool.rotation.x = -Math.PI / 2;
      pool.scale.set(1.25, 0.8, 1);
      group.add(pool);
      /* 遗体（俯卧/侧卧，头朝西，脚朝东） */
      box(0.72, 0.26, 0.44, matCloth, -1.92, 0.16, 0.72, 0, -0.14, 0.03);
      box(0.58, 0.09, 0.36, matClothGold, -1.95, 0.31, 0.72, 0, -0.14, 0.02);
      const head = new T.Mesh(new T.SphereGeometry(0.15, 16, 12), matSkin);
      head.position.set(-2.36, 0.2, 0.6);
      head.scale.set(1, 0.95, 0.95);
      group.add(head);
      box(0.16, 0.09, 0.2, matCloth, -2.26, 0.27, 0.66, 0, -0.2, 0);
      /* 双臂：一只手伸向房门方向 */
      box(0.48, 0.12, 0.16, matCloth, -1.5, 0.14, 1.02, 0, 0.42, 0);
      const hand = new T.Mesh(new T.SphereGeometry(0.075, 12, 10), matSkin);
      hand.position.set(-1.2, 0.14, 1.05);
      hand.scale.set(1.15, 0.7, 1.15);
      group.add(hand);
      box(0.44, 0.12, 0.15, matCloth, -1.62, 0.15, 0.4, 0, -0.34, 0);
      /* 双腿与鞋 */
      box(0.82, 0.17, 0.18, matCloth, -1.28, 0.13, 0.74, 0, -0.08, 0);
      box(0.82, 0.17, 0.18, matCloth, -1.24, 0.12, 0.94, 0, -0.14, 0);
      box(0.26, 0.16, 0.2, matLeatherDark, -0.86, 0.11, 0.7, 0, 0.06, 0);
      box(0.26, 0.16, 0.2, matLeatherDark, -0.82, 0.1, 0.98, 0, -0.08, 0);
      /* 手里攥着的半张残页 */
      box(0.18, 0.012, 0.12, matPaper, -1.13, 0.13, 1.16, 0, 0.5, 0.08);
      /* 地上的怀表（停摆） */
      const watch = plane(0.24, 0.24, matWatch, -2.55, 0.03, 2.25, -Math.PI / 2);
      watch.renderOrder = 2;
      cyl(0.045, 0.045, 0.02, 12, matBrass, -2.55, 0.02, 2.41);
      cyl(0.018, 0.018, 0.04, 8, matBrass, -2.55, 0.025, 2.44, Math.PI / 2);
      /* 遗体旁散落的碎玻璃 */
      [[-2.28, 2.1], [-2.42, 2.34], [-2.7, 2.16], [-2.66, 2.46]].forEach(function (p, i) {
        box(0.05 + i * 0.008, 0.012, 0.035, matWindowGlow, p[0], 0.02, p[1], 0, i * 0.7, 0);
      });

      /* ---------- 东南角：皮扶手椅与边柜 ---------- */

      box(0.9, 0.42, 0.9, matLeather, 3.4, 0.34, 2.4);
      box(0.82, 0.16, 0.82, matLeatherDark, 3.4, 0.6, 2.4);
      box(0.94, 0.86, 0.2, matLeatherDark, 3.4, 0.85, 2.88, -0.12, 0, 0);
      box(0.2, 0.62, 0.86, matLeatherDark, 2.98, 0.62, 2.4);
      box(0.2, 0.62, 0.86, matLeatherDark, 3.82, 0.62, 2.4);
      [[3.0, 2.78], [3.8, 2.78], [3.0, 2.02], [3.8, 2.02]].forEach(function (p) {
        cyl(0.04, 0.035, 0.14, 8, matWoodDark, p[0], 0.07, p[1]);
      });
      /* 南墙边柜 */
      box(1.5, 0.86, 0.56, matWoodDark, 3.5, 0.43, 3.28);
      box(1.58, 0.08, 0.62, matWood, 3.5, 0.9, 3.28);
      box(0.62, 0.5, 0.04, matWood, 3.14, 0.46, 2.99);
      box(0.62, 0.5, 0.04, matWood, 3.86, 0.46, 2.99);
      cyl(0.03, 0.03, 0.08, 8, matBrass, 3.14, 0.5, 2.96, Math.PI / 2);
      cyl(0.03, 0.03, 0.08, 8, matBrass, 3.86, 0.5, 2.96, Math.PI / 2);
      /* 柜上酒瓶与杯 */
      cyl(0.055, 0.075, 0.32, 12, matWoodDark, 3.1, 1.1, 3.28);
      cyl(0.02, 0.02, 0.12, 8, matWoodDark, 3.1, 1.32, 3.28);
      cyl(0.045, 0.05, 0.12, 12, matLampGlow, 3.42, 1.0, 3.26);
      /* 南墙装饰画 */
      box(0.88, 1.06, 0.06, matWoodDark, -0.75, 1.95, 3.53);
      plane(0.76, 0.94, matPainting, -0.75, 1.95, 3.49, 0, Math.PI);

      /* ---------- 灯光 ---------- */

      group.add(new T.HemisphereLight(0x8a7a68, 0x0e0906, 0.42));
      const ceilLamp = new T.PointLight(0xffd2a0, 5.0, 8.5, 2);
      ceilLamp.position.set(0, 2.82, 1.5);
      group.add(ceilLamp);
      const cornerLight = new T.PointLight(0xffb478, 2.2, 4.5, 2);
      cornerLight.position.set(2.8, 2.2, 2.9);
      group.add(cornerLight);

      return group;
    }
  });
})(window);
