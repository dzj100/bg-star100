/* 合议侦探 · 听风庄前院 3D 场景定义 */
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
    id: 'gate',
    bounds: { minX: -5.5, maxX: 5.5, minZ: -4.6, maxZ: 4.4, height: 4.6 },
    eyeHeight: 1.6,
    spawn: { x: -0.6, z: 3.1, yaw: 0, pitch: -2 },
    fog: { color: 0x1b2432, density: 0.011 },
    colliders: [
      { minX: -2.9, maxX: 0.2, minZ: 3.95, maxZ: 4.45 },
      { minX: 1.6, maxX: 3.2, minZ: 2.15, maxZ: 3.65 },
      { minX: 4.8, maxX: 5.5, minZ: -0.2, maxZ: 0.6 },
      { minX: -5.5, maxX: -4.65, minZ: -0.9, maxZ: 1.5 },
      { minX: -4.7, maxX: -0.6, minZ: -4.6, maxZ: -4.2 },
      { minX: -0.6, maxX: 5.5, minZ: -4.6, maxZ: -4.3 }
    ],
    anchors: {
      'gate-east-lantern': { x: 4.7, y: 1.7, z: 0.2 },
      'gate-south-well': { x: 2.25, y: 1.25, z: 2.0 },
      'gate-well-bundle': { x: 2.72, y: 1.05, z: 1.98 },
      'gate-west-rack': { x: -4.7, y: 1.32, z: 0.3 },
      'gate-north-screen': { x: -2.55, y: 1.42, z: -4.02 },
      'gate-west-wall': { x: -4.6, y: 1.15, z: -2.4 },
      'gate-drain-grate': { x: 4.1, y: 0.85, z: 2.8 },
      'gate-to-hall': { x: 0.7, y: 1.45, z: -4.1 }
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

      /* 青石地 */
      const slabTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(301);
        g.fillStyle = '#1f2728';
        g.fillRect(0, 0, w, h);
        const cols = 4;
        const rows = 4;
        const sw = w / cols;
        const sh = h / rows;
        for (let row = 0; row < rows; row++) {
          for (let col = -1; col <= cols; col++) {
            const x = col * sw + (row % 2 ? sw / 2 : 0);
            const y = row * sh;
            const base = ['#566463', '#4c5a59', '#5e6c69', '#445254'][Math.floor(r() * 4)];
            g.fillStyle = base;
            g.fillRect(x + 4, y + 4, sw - 8, sh - 8);
            for (let i = 0; i < 16; i++) {
              g.fillStyle = r() > 0.5 ? 'rgba(176,196,194,.05)' : 'rgba(0,0,0,.16)';
              g.fillRect(x + 8 + r() * (sw - 30), y + 8 + r() * (sh - 26), 4 + r() * 22, 2 + r() * 6);
            }
            g.strokeStyle = 'rgba(0,0,0,.62)';
            g.lineWidth = 3;
            g.strokeRect(x + 3, y + 3, sw - 6, sh - 6);
            g.strokeStyle = 'rgba(170,190,188,.08)';
            g.lineWidth = 1.5;
            g.strokeRect(x + 6, y + 6, sw - 12, sh - 12);
          }
        }
        for (let i = 0; i < 28; i++) {
          g.fillStyle = 'rgba(42,62,42,.22)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 8 + r() * 26, 5 + r() * 14, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
        for (let i = 0; i < 44; i++) {
          g.fillStyle = 'rgba(170,198,208,.06)';
          g.fillRect(r() * w, r() * h, 10 + r() * 34, 2 + r() * 3);
        }
      });
      slabTex.wrapS = slabTex.wrapT = T.RepeatWrapping;
      slabTex.repeat.set(4.5, 4);

      /* 院墙：灰泥 + 青砖墙裙 */
      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(307);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#636a66');
        gr.addColorStop(0.48, '#555c59');
        gr.addColorStop(0.49, '#434d4f');
        gr.addColorStop(1, '#2c3538');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 30; i++) {
          g.fillStyle = 'rgba(10,14,14,.25)';
          g.fillRect(r() * w, 0, 2 + r() * 5, 30 + r() * 110);
        }
        const baseY = h * 0.49;
        g.strokeStyle = 'rgba(0,0,0,.45)';
        g.lineWidth = 1.6;
        for (let y = baseY; y <= h; y += 18) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = (Math.round((y - baseY) / 18) % 2) ? 22 : 0;
          for (let x = off; x < w; x += 44) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, Math.min(h, y + 18)); g.stroke();
          }
        }
        g.fillStyle = 'rgba(120,132,128,.06)';
        for (let i = 0; i < 60; i++) {
          g.fillRect(r() * w, baseY + r() * (h - baseY), 10 + r() * 24, 3 + r() * 5);
        }
        g.fillStyle = 'rgba(8,10,10,.5)';
        g.fillRect(0, h - 16, w, 16);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(3, 1);

      /* 北侧屏门砖雕 */
      const screenTex = canvasTex(512, 384, function (g, w, h) {
        const r = rng(311);
        g.fillStyle = '#4a5355';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.45)';
        g.lineWidth = 2;
        for (let y = 0; y <= h; y += 32) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = ((y / 32) % 2) ? 32 : 0;
          for (let x = off; x < w; x += 64) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke();
          }
        }
        g.strokeStyle = 'rgba(160,178,174,.35)';
        g.lineWidth = 8;
        g.strokeRect(28, 28, w - 56, h - 56);
        g.strokeStyle = 'rgba(0,0,0,.5)';
        g.lineWidth = 3;
        g.strokeRect(40, 40, w - 80, h - 80);
        /* 四角与顶部铜钉 */
        [[70, 70], [w - 70, 70], [70, h - 70], [w - 70, h - 70], [w / 2, 62]].forEach(function (p) {
          g.fillStyle = '#b08c48';
          g.beginPath(); g.arc(p[0], p[1], 11, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(60,42,16,.6)';
          g.beginPath(); g.arc(p[0] + 2, p[1] + 2, 5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#f0d898';
          g.beginPath(); g.arc(p[0] - 3, p[1] - 3, 3, 0, Math.PI * 2); g.fill();
        });
        /* 四象纹 */
        g.strokeStyle = 'rgba(182,200,196,.35)';
        g.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          const cx = 150 + (i % 2) * 212;
          const cy = 150 + Math.floor(i / 2) * 118;
          g.beginPath(); g.arc(cx, cy, 36, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.stroke();
          g.beginPath();
          g.moveTo(cx - 30, cy); g.lineTo(cx + 30, cy);
          g.moveTo(cx, cy - 30); g.lineTo(cx, cy + 30);
          g.stroke();
        }
        g.fillStyle = 'rgba(214,224,216,.82)';
        g.font = 'bold 42px serif';
        g.textAlign = 'center';
        g.fillText('四象守门', w / 2, h / 2 + 16);
        g.font = '16px serif';
        g.fillStyle = 'rgba(190,204,198,.6)';
        g.fillText('听风庄匠作', w / 2, h / 2 + 52);
        g.fillStyle = 'rgba(140,42,30,.85)';
        g.fillRect(w / 2 + 68, h / 2 + 38, 24, 24);
        g.textAlign = 'left';
        for (let i = 0; i < 260; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 3);
        }
      });

      /* 南侧照壁 */
      const zhaobiTex = canvasTex(512, 320, function (g, w, h) {
        const r = rng(313);
        g.fillStyle = '#3a4040';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.4)';
        g.lineWidth = 2;
        for (let y = 0; y <= h; y += 26) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = ((y / 26) % 2) ? 26 : 0;
          for (let x = off; x < w; x += 52) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 26); g.stroke();
          }
        }
        g.strokeStyle = 'rgba(176,194,190,.4)';
        g.lineWidth = 5;
        g.beginPath(); g.arc(w / 2, h / 2, 90, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(w / 2, h / 2, 68, 0, Math.PI * 2); g.stroke();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          g.beginPath();
          g.ellipse(w / 2 + Math.cos(a) * 46, h / 2 + Math.sin(a) * 46, 20, 10, a, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = 'rgba(206,216,208,.75)';
        g.font = 'bold 34px serif';
        g.textAlign = 'center';
        g.fillText('听风', w / 2, h / 2 + 12);
        g.textAlign = 'left';
        g.strokeStyle = 'rgba(140,150,146,.4)';
        g.lineWidth = 6;
        g.strokeRect(18, 18, w - 36, h - 36);
        for (let i = 0; i < 120; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * w, r() * h, 3 + r() * 12, 1 + r() * 3);
        }
      });

      /* 正厅朱漆大门 */
      const doorTex = canvasTex(384, 512, function (g, w, h) {
        const r = rng(317);
        g.fillStyle = '#5a1f16';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#1c0c08';
        g.fillRect(w / 2 - 4, 0, 8, h);
        g.strokeStyle = 'rgba(20,8,6,.5)';
        g.lineWidth = 3;
        for (let x = 64; x < w; x += 64) {
          if (Math.abs(x - w / 2) < 12) continue;
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        for (let row = 0; row < 5; row++) {
          for (let col = 0; col < 5; col++) {
            const x = 48 + col * 70 + (col >= 2 ? 16 : 0);
            const y = 70 + row * 74;
            g.fillStyle = '#b58e44';
            g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(70,50,18,.55)';
            g.beginPath(); g.arc(x + 2, y + 2, 4, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#f2daa0';
            g.beginPath(); g.arc(x - 3, y - 3, 2.4, 0, Math.PI * 2); g.fill();
          }
        }
        [w / 2 - 56, w / 2 + 56].forEach(function (x) {
          g.strokeStyle = '#c8a050';
          g.lineWidth = 7;
          g.beginPath(); g.arc(x, 300, 22, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#a88240';
          g.beginPath(); g.arc(x, 276, 9, 0, Math.PI * 2); g.fill();
        });
        g.strokeStyle = 'rgba(190,150,80,.6)';
        g.lineWidth = 6;
        g.strokeRect(10, 10, w - 20, h - 20);
        for (let i = 0; i < 200; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,190,140,.03)' : 'rgba(0,0,0,.16)';
          g.fillRect(r() * w, r() * h, 2 + r() * 8, 2 + r() * 14);
        }
      });

      /* 门额匾 */
      const plaqueTex = canvasTex(256, 128, function (g, w, h) {
        g.fillStyle = '#1d1310';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#b08a46';
        g.lineWidth = 8;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.strokeStyle = 'rgba(220,180,100,.35)';
        g.lineWidth = 2;
        g.strokeRect(16, 16, w - 32, h - 32);
        g.fillStyle = '#d9b262';
        g.font = 'bold 44px serif';
        g.textAlign = 'center';
        g.fillText('万剑厅', w / 2, h / 2 + 16);
        g.textAlign = 'left';
      });

      /* 四象数盘 */
      const dialsTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(331);
        g.fillStyle = '#2c3234';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.5)';
        g.lineWidth = 4;
        g.strokeRect(6, 6, w - 12, h - 12);
        for (let i = 0; i < 90; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(180,196,190,.05)' : 'rgba(0,0,0,.18)';
          g.fillRect(r() * w, r() * h, 3 + r() * 9, 2 + r() * 4);
        }
        const labels = ['东', '南', '西', '北'];
        for (let i = 0; i < 4; i++) {
          const cx = 72 + (i % 2) * 112;
          const cy = 72 + Math.floor(i / 2) * 112;
          g.fillStyle = '#8d6d34';
          g.beginPath(); g.arc(cx, cy, 40, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#b8934c';
          g.beginPath(); g.arc(cx, cy, 33, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(50,36,14,.7)';
          g.lineWidth = 3;
          for (let k = 0; k < 12; k++) {
            const a = k * Math.PI / 6;
            g.beginPath();
            g.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
            g.lineTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
            g.stroke();
          }
          g.fillStyle = '#2a2012';
          g.font = 'bold 26px serif';
          g.textAlign = 'center';
          g.fillText(labels[i], cx, cy + 9);
        }
        g.textAlign = 'left';
      });

      /* 灯笼纸罩（墨书「七」） */
      const lanternTex = canvasTex(256, 256, function (g, w, h) {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#7d1a12');
        gr.addColorStop(0.5, '#d6402c');
        gr.addColorStop(1, '#7d1a12');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(60,14,8,.55)';
        g.lineWidth = 4;
        for (let x = 32; x < w; x += 32) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.lineWidth = 6;
        g.beginPath(); g.moveTo(0, 22); g.lineTo(w, 22); g.moveTo(0, h - 22); g.lineTo(w, h - 22); g.stroke();
        g.fillStyle = 'rgba(30,10,6,.88)';
        g.font = 'bold 124px serif';
        g.textAlign = 'center';
        g.fillText('七', w / 2, h / 2 + 44);
        g.textAlign = 'left';
        const glow = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 150);
        glow.addColorStop(0, 'rgba(255,210,130,.4)');
        glow.addColorStop(1, 'rgba(255,210,130,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
      });

      /* 井台刻字 */
      const wellMarkTex = canvasTex(128, 128, function (g, w, h) {
        g.fillStyle = '#4a5250';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = i % 2 ? 'rgba(0,0,0,.16)' : 'rgba(200,210,206,.05)';
          g.fillRect((i * 37) % w, (i * 53) % h, 8, 4);
        }
        g.fillStyle = 'rgba(22,22,20,.85)';
        g.font = 'bold 78px serif';
        g.textAlign = 'center';
        g.fillText('三', w / 2, h / 2 + 28);
        g.textAlign = 'left';
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: slabTex, roughness: 0.78, metalness: 0.1 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.94 });
      const matWallDark = new T.MeshStandardMaterial({ color: 0x3e4648, roughness: 0.92 });
      const matTile = new T.MeshStandardMaterial({ color: 0x303a3e, roughness: 0.82, metalness: 0.08 });
      const matStone = new T.MeshStandardMaterial({ color: 0x6a7370, roughness: 0.86 });
      const matStoneDark = new T.MeshStandardMaterial({ color: 0x424b4d, roughness: 0.88 });
      const matWood = new T.MeshStandardMaterial({ color: 0x5b4028, roughness: 0.72 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x35261a, roughness: 0.78 });
      const matRed = new T.MeshStandardMaterial({ color: 0x6e2319, roughness: 0.66, metalness: 0.08 });
      const matGold = new T.MeshStandardMaterial({ color: 0xb18a48, roughness: 0.4, metalness: 0.82 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.38, metalness: 0.78 });
      const matWater = new T.MeshStandardMaterial({ color: 0x1b2c33, roughness: 0.1, metalness: 0.7 });
      const matRope = new T.MeshStandardMaterial({ color: 0x867450, roughness: 0.95 });
      const matDust = new T.MeshBasicMaterial({ color: 0x8a8878, transparent: true, opacity: 0.36, depthWrite: false });
      const matScreen = new T.MeshStandardMaterial({ map: screenTex, roughness: 0.9 });
      const matZhaobi = new T.MeshStandardMaterial({ map: zhaobiTex, roughness: 0.9 });
      const matDoor = new T.MeshStandardMaterial({ map: doorTex, roughness: 0.62, metalness: 0.08 });
      const matPlaque = new T.MeshStandardMaterial({ map: plaqueTex, roughness: 0.6, metalness: 0.2 });
      const matDials = new T.MeshStandardMaterial({ map: dialsTex, roughness: 0.56, metalness: 0.32 });
      const matLantern = new T.MeshBasicMaterial({ map: lanternTex, toneMapped: false });
      const matGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matWellMark = new T.MeshStandardMaterial({ map: wellMarkTex, roughness: 0.9 });

      /* ---------- 地面与院墙 ---------- */

      plane(12.2, 10.2, matFloor, 0, 0, -0.1, -Math.PI / 2);

      box(12.2, 3.4, 0.24, matWall, 0, 1.7, 4.62);
      box(12.5, 0.18, 0.52, matTile, 0, 3.48, 4.62);
      box(0.24, 3.4, 9.8, matWall, -5.62, 1.7, 0.1);
      box(0.52, 0.18, 10.0, matTile, -5.62, 3.48, 0.1);
      box(0.24, 3.4, 9.8, matWall, 5.62, 1.7, 0.1);
      box(0.52, 0.18, 10.0, matTile, 5.62, 3.48, 0.1);

      /* ---------- 南侧照壁 ---------- */

      box(3.1, 0.35, 0.62, matStone, -1.35, 0.18, 4.15);
      box(2.9, 2.2, 0.3, matWallDark, -1.35, 1.45, 4.15);
      plane(2.72, 2.02, matZhaobi, -1.35, 1.45, 3.99, 0, Math.PI);
      box(3.32, 0.18, 0.74, matTile, -1.35, 2.66, 4.15);
      box(3.42, 0.1, 0.2, matTile, -1.35, 2.79, 4.15);

      /* ---------- 北侧：屏门砖雕与正厅立面 ---------- */

      box(4.1, 3.0, 0.3, matWallDark, -2.55, 1.5, -4.48);
      plane(4.0, 2.7, matScreen, -2.55, 1.55, -4.31);
      box(4.4, 0.2, 0.72, matTile, -2.55, 3.1, -4.44);
      box(4.5, 0.1, 0.2, matTile, -2.55, 3.24, -4.44);
      box(4.1, 0.3, 0.5, matStoneDark, -2.55, 0.15, -4.4);

      /* 正厅立面 */
      box(6.2, 4.6, 0.3, matWall, 2.5, 2.3, -4.85);
      box(6.34, 0.2, 0.9, matTile, 2.5, 4.52, -4.5);
      box(0.24, 4.0, 0.24, matRed, -0.32, 2.0, -4.6);
      box(0.24, 4.0, 0.24, matRed, 1.98, 2.0, -4.6);
      box(0.24, 4.0, 0.24, matRed, 3.62, 2.0, -4.6);
      box(0.24, 4.0, 0.24, matRed, 5.1, 2.0, -4.6);
      box(2.3, 3.0, 0.14, matWoodDark, 0.7, 1.5, -4.66);
      plane(1.9, 2.8, matDoor, 0.7, 1.4, -4.58);
      box(2.5, 0.2, 0.22, matRed, 0.7, 3.04, -4.62);
      box(2.4, 0.12, 0.55, matStone, 0.7, 0.06, -4.42);
      plane(1.25, 0.55, matPlaque, 0.7, 3.46, -4.66);
      /* 四象数盘 */
      box(0.92, 0.92, 0.08, matGold, 2.68, 1.35, -4.67);
      plane(0.84, 0.84, matDials, 2.68, 1.35, -4.62);
      /* 门侧灯 */
      [0.0, 1.4].forEach(function (lx) {
        cyl(0.02, 0.02, 0.3, 6, matGold, lx - 0.18, 2.85, -4.42);
        cyl(0.09, 0.09, 0.2, 12, matGlow, lx - 0.18, 2.62, -4.42);
      });
      const doorLight = new T.PointLight(0xffb45a, 8.0, 9.0, 2);
      doorLight.position.set(0.7, 2.5, -3.9);
      group.add(doorLight);

      /* ---------- 南侧古井 ---------- */

      const wellX = 2.4;
      const wellZ = 2.9;
      box(1.9, 0.08, 1.9, matStone, wellX, 0.04, wellZ);
      cyl(0.66, 0.72, 0.74, 18, matStone, wellX, 0.43, wellZ);
      cyl(0.76, 0.76, 0.1, 18, matStoneDark, wellX, 0.83, wellZ);
      const wellWater = new T.Mesh(new T.CircleGeometry(0.52, 18), matWater);
      wellWater.rotation.x = -Math.PI / 2;
      wellWater.position.set(wellX, 0.85, wellZ);
      group.add(wellWater);
      plane(0.44, 0.44, matWellMark, wellX, 0.5, wellZ - 0.79, 0, Math.PI);
      /* 井架与辘轳 */
      box(0.11, 1.85, 0.11, matWoodDark, wellX - 0.74, 0.92, wellZ);
      box(0.11, 1.85, 0.11, matWoodDark, wellX + 0.74, 0.92, wellZ);
      cyl(0.05, 0.05, 1.55, 8, matWood, wellX, 1.76, wellZ, 0, 0, Math.PI / 2);
      cyl(0.025, 0.025, 1.05, 6, matRope, wellX, 1.24, wellZ);
      cyl(0.026, 0.026, 1.1, 6, matRope, wellX, 0.9, wellZ - 0.62, 0, 0, Math.PI / 2);
      cyl(0.14, 0.11, 0.24, 10, matWood, wellX + 0.45, 0.5, wellZ - 0.35);
      cyl(0.16, 0.16, 0.03, 10, matWoodDark, wellX + 0.45, 0.62, wellZ - 0.35);

      /* ---------- 东侧灯笼 ---------- */

      cyl(0.2, 0.27, 0.2, 10, matStone, 5.15, 0.1, 0.2);
      box(0.12, 2.7, 0.12, matWoodDark, 5.15, 1.35, 0.2);
      box(0.78, 0.08, 0.08, matWoodDark, 4.82, 2.6, 0.2);
      cyl(0.012, 0.012, 0.24, 6, matGold, 4.78, 2.46, 0.2);
      const lanternMesh = cyl(0.23, 0.23, 0.52, 16, matLantern, 4.78, 1.94, 0.2);
      lanternMesh.rotation.y = -Math.PI / 2;
      cyl(0.13, 0.13, 0.06, 12, matGold, 4.78, 2.23, 0.2);
      cyl(0.13, 0.13, 0.06, 12, matGold, 4.78, 1.65, 0.2);
      cyl(0.02, 0.02, 0.3, 6, matRed, 4.78, 1.48, 0.2);
      const lanternLight = new T.PointLight(0xffb45a, 9.0, 10.0, 2);
      lanternLight.position.set(4.55, 1.9, 0.2);
      group.add(lanternLight);

      /* ---------- 西侧兵器架 ---------- */

      box(0.04, 1.9, 1.86, matWoodDark, -5.0, 1.32, 0.3);
      box(0.12, 2.2, 0.12, matWoodDark, -4.94, 1.1, -0.62);
      box(0.12, 2.2, 0.12, matWoodDark, -4.94, 1.1, 1.22);
      box(0.2, 0.1, 0.2, matWoodDark, -4.98, 0.05, -0.62);
      box(0.2, 0.1, 0.2, matWoodDark, -4.98, 0.05, 1.22);
      box(0.1, 0.1, 1.95, matWood, -4.9, 0.55, 0.3);
      box(0.1, 0.1, 1.95, matWood, -4.9, 1.45, 0.3);
      box(0.12, 0.1, 2.02, matWoodDark, -4.92, 2.2, 0.3);
      /* 上层空位积灰轮廓 */
      plane(0.15, 1.05, matDust, -4.95, 1.6, 0.4, 0, Math.PI / 2);
      /* 上油封存的长兵 */
      [-0.38, -0.08, 0.82, 1.08].forEach(function (z, i) {
        cyl(0.024, 0.024, 2.4, 6, matWood, -4.88, 1.22, z);
        if (i % 2 === 0) {
          cyl(0.01, 0.055, 0.3, 6, matSteel, -4.88, 2.54, z);
        } else {
          box(0.03, 0.36, 0.12, matSteel, -4.88, 2.5, z);
          box(0.03, 0.2, 0.3, matSteel, -4.88, 2.36, z);
        }
      });

      /* ---------- 灯光 ---------- */

      group.add(new T.AmbientLight(0x6f7f95, 0.55));
      group.add(new T.HemisphereLight(0xa8b8cc, 0x3a3f40, 1.15));
      const moon = new T.DirectionalLight(0xaac4e6, 1.35);
      moon.position.set(-3, 8, 4);
      group.add(moon);
      const fill = new T.PointLight(0xa8c2e8, 8.0, 16.0, 2);
      fill.position.set(-0.6, 3.4, 0.8);
      group.add(fill);
      const wellLight = new T.PointLight(0x8fb2d8, 4.5, 8.0, 2);
      wellLight.position.set(2.4, 2.2, 2.2);
      group.add(wellLight);

      return group;
    }
  });
})(window);
