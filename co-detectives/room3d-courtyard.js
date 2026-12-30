/* 合议侦探 · 庭院与后廊 3D 场景定义 */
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
    id: 'courtyard',
    bounds: { minX: -6.0, maxX: 6.0, minZ: -5.0, maxZ: 4.5, height: 4.5 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 3.6, yaw: 0, pitch: -2 },
    fog: { color: 0x0a1018, density: 0.026 },
    colliders: [
      { minX: -6.0, maxX: 6.0, minZ: -5.0, maxZ: -4.35 },
      { minX: 0.2, maxX: 3.4, minZ: -4.35, maxZ: -3.1 },
      { minX: -6.0, maxX: -4.35, minZ: -1.9, maxZ: 0.7 },
      { minX: 4.6, maxX: 5.3, minZ: -2.4, maxZ: -1.7 },
      { minX: 2.6, maxX: 3.6, minZ: 1.8, maxZ: 2.5 }
    ],
    anchors: {
      'yard-shed': { x: -4.95, y: 1.15, z: -0.45 },
      'yard-path': { x: -1.5, y: 0.8, z: -1.55 },
      'yard-window': { x: 1.75, y: 1.5, z: -4.2 }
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

      const groundTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(501);
        g.fillStyle = '#1d1c16';
        g.fillRect(0, 0, w, h);
        /* 湿泥与碎石 */
        for (let i = 0; i < 90; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(58,52,38,.35)' : 'rgba(8,10,8,.45)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 10 + r() * 50, 8 + r() * 30, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
        for (let i = 0; i < 1400; i++) {
          const c = ['#3a3a30', '#4a4636', '#2a2c24', '#55503c'][Math.floor(r() * 4)];
          g.fillStyle = c;
          g.globalAlpha = 0.35 + r() * 0.4;
          const x = r() * w;
          const y = r() * h;
          g.beginPath();
          g.ellipse(x, y, 1 + r() * 3.5, 1 + r() * 2.5, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        /* 苔藓 */
        for (let i = 0; i < 40; i++) {
          g.fillStyle = 'rgba(40,58,34,.28)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 12 + r() * 30, 8 + r() * 18, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      });
      groundTex.wrapS = groundTex.wrapT = T.RepeatWrapping;
      groundTex.repeat.set(4, 3.2);

      const facadeTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(509);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#2c2a26');
        gr.addColorStop(0.5, '#252320');
        gr.addColorStop(0.51, '#2a221a');
        gr.addColorStop(1, '#171310');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 雨渍与剥落灰泥 */
        for (let i = 0; i < 26; i++) {
          g.fillStyle = 'rgba(10,10,8,.3)';
          g.fillRect(r() * w, 0, 2 + r() * 5, 40 + r() * 120);
        }
        for (let i = 0; i < 18; i++) {
          g.fillStyle = 'rgba(80,74,62,.22)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 16 + r() * 36, 10 + r() * 22, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
        /* 砖缝（下半截） */
        g.strokeStyle = 'rgba(0,0,0,.35)';
        g.lineWidth = 1.5;
        for (let y = h * 0.52; y < h; y += 20) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = ((y - h * 0.52) / 20) % 2 ? 24 : 0;
          for (let x = off; x < w; x += 48) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 20); g.stroke();
          }
        }
        g.fillStyle = 'rgba(10,8,6,.45)';
        g.fillRect(0, h - 26, w, 26);
        g.fillStyle = 'rgba(46,40,32,.3)';
        g.fillRect(0, h * 0.48, w, 6);
      });
      facadeTex.wrapS = T.RepeatWrapping;
      facadeTex.repeat.set(3, 1);

      const plankTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(521);
        g.fillStyle = '#2e2418';
        g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 32) {
          g.fillStyle = 'rgba(0,0,0,.45)';
          g.fillRect(x + 29, 0, 3, h);
          g.fillStyle = 'rgba(120,90,56,.08)';
          g.fillRect(x + 2, 0, 12, h);
        }
        for (let i = 0; i < 400; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(150,120,80,.05)' : 'rgba(0,0,0,.16)';
          g.fillRect(r() * w, r() * h, 1 + r() * 2, 4 + r() * 16);
        }
      });
      plankTex.wrapS = plankTex.wrapT = T.RepeatWrapping;

      const stoneTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(523);
        g.fillStyle = '#2a2b2a';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 14; i++) {
          const x = r() * w;
          const y = r() * h;
          const rw = 50 + r() * 70;
          const rh = 34 + r() * 46;
          g.fillStyle = r() > 0.5 ? 'rgba(92,96,94,.45)' : 'rgba(52,56,56,.6)';
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + rw, y + r() * 10);
          g.lineTo(x + rw - r() * 12, y + rh);
          g.lineTo(x + r() * 10, y + rh - r() * 8);
          g.closePath();
          g.fill();
          g.strokeStyle = 'rgba(8,10,10,.7)';
          g.lineWidth = 3;
          g.stroke();
        }
        /* 高光湿意 */
        for (let i = 0; i < 30; i++) {
          g.fillStyle = 'rgba(190,210,220,.07)';
          g.fillRect(r() * w, r() * h, 8 + r() * 30, 2 + r() * 3);
        }
      });
      stoneTex.wrapS = stoneTex.wrapT = T.RepeatWrapping;
      stoneTex.repeat.set(2, 2);

      const windowTex = canvasTex(256, 320, function (g, w, h) {
        /* 书房亮灯的窗：暖光透过窗帘，雨痕纵横 */
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#5a3c1e');
        gr.addColorStop(0.45, '#d09a52');
        gr.addColorStop(0.7, '#a8783c');
        gr.addColorStop(1, '#3a2816');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(46,28,14,.6)';
        g.fillRect(0, 0, 46, h);
        g.fillRect(w - 46, 0, 46, h);
        /* 窗内隐约的灯影与书架 */
        const lamp = g.createRadialGradient(w * 0.62, h * 0.56, 4, w * 0.62, h * 0.56, 80);
        lamp.addColorStop(0, 'rgba(255,238,196,.95)');
        lamp.addColorStop(0.4, 'rgba(255,206,128,.5)');
        lamp.addColorStop(1, 'rgba(255,206,128,0)');
        g.fillStyle = lamp;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(30,18,10,.55)';
        g.fillRect(52, h * 0.34, 26, h * 0.4);
        g.fillRect(82, h * 0.4, 18, h * 0.34);
        g.fillRect(w - 100, h * 0.42, 40, h * 0.3);
        /* 窗棂 */
        g.strokeStyle = '#120c07';
        g.lineWidth = 12;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 7;
        g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        g.beginPath(); g.moveTo(0, h / 3); g.lineTo(w, h / 3); g.stroke();
        g.beginPath(); g.moveTo(0, h * 2 / 3); g.lineTo(w, h * 2 / 3); g.stroke();
        /* 外窗雨珠与流痕 */
        const r = rng(541);
        g.strokeStyle = 'rgba(190,214,232,.42)';
        g.lineWidth = 1.4;
        for (let i = 0; i < 130; i++) {
          const x = r() * w;
          const y = r() * h;
          const len = 8 + r() * 26;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - len * 0.2, y + len);
          g.stroke();
        }
        g.fillStyle = 'rgba(210,230,244,.45)';
        for (let i = 0; i < 46; i++) {
          g.beginPath();
          g.arc(r() * w, r() * h, 0.8 + r() * 1.6, 0, Math.PI * 2);
          g.fill();
        }
      });

      const darkWinTex = canvasTex(256, 320, function (g, w, h) {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#0c151d');
        gr.addColorStop(0.6, '#15222c');
        gr.addColorStop(1, '#0d1418');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(160,190,208,.15)';
        g.lineWidth = 1.2;
        const r = rng(547);
        for (let i = 0; i < 60; i++) {
          const x = r() * w;
          const y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - 3, y + 14);
          g.stroke();
        }
        g.strokeStyle = '#100c08';
        g.lineWidth = 12;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 7;
        g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      });

      const doorTex = canvasTex(256, 320, function (g, w, h) {
        g.fillStyle = '#2c2014';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.6)';
        g.lineWidth = 4;
        for (let x = 32; x < w; x += 32) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.strokeStyle = 'rgba(120,94,58,.35)';
        g.lineWidth = 6;
        g.strokeRect(18, 18, w - 36, h * 0.42);
        g.strokeRect(18, h * 0.52, w - 36, h * 0.4);
        g.fillStyle = '#6a5a3c';
        g.beginPath(); g.arc(w - 48, h * 0.52, 11, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(14,10,6,.45)';
        g.fillRect(0, h - 40, w, 40);
      });

      const rainTex = canvasTex(256, 512, function (g, w, h) {
        const r = rng(557);
        g.clearRect(0, 0, w, h);
        for (let i = 0; i < 150; i++) {
          const x = r() * w;
          const y = r() * h;
          const len = 30 + r() * 78;
          const a = 0.08 + r() * 0.16;
          const gr = g.createLinearGradient(x, y, x - len * 0.18, y + len);
          gr.addColorStop(0, 'rgba(190,214,232,0)');
          gr.addColorStop(0.5, 'rgba(190,214,232,' + a.toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(190,214,232,0)');
          g.strokeStyle = gr;
          g.lineWidth = 1 + r() * 1.2;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - len * 0.18, y + len);
          g.stroke();
        }
      });
      rainTex.wrapS = rainTex.wrapT = T.RepeatWrapping;

      const pathMudTex = canvasTex(512, 512, function (g, w, h) {
        /* 石板路：湿石板 + 泥泞脚印 */
        const r = rng(563);
        g.fillStyle = '#171813';
        g.fillRect(0, 0, w, h);
        const slabW = 128;
        const slabH = 86;
        for (let row = 0; row < 6; row++) {
          for (let col = -1; col < 5; col++) {
            const x = col * slabW + (row % 2 ? 64 : 0);
            const y = row * slabH;
            g.fillStyle = ['#3a3c38', '#333633', '#42443e', '#2e312e'][Math.floor(r() * 4)];
            g.beginPath();
            g.moveTo(x + 6 + r() * 8, y + 6 + r() * 6);
            g.lineTo(x + slabW - 8 - r() * 8, y + 5 + r() * 8);
            g.lineTo(x + slabW - 6 - r() * 8, y + slabH - 8 - r() * 6);
            g.lineTo(x + 7 + r() * 8, y + slabH - 6 - r() * 8);
            g.closePath();
            g.fill();
            g.strokeStyle = 'rgba(8,10,8,.85)';
            g.lineWidth = 5;
            g.stroke();
            g.fillStyle = 'rgba(180,205,218,.08)';
            g.fillRect(x + 16, y + 14, slabW - 48, 6);
          }
        }
        /* 泥泞脚印一串（朝柴房方向） */
        function footprint(x, y, rot, scale) {
          g.save();
          g.translate(x, y);
          g.rotate(rot);
          g.scale(scale, scale);
          g.fillStyle = 'rgba(16,12,8,.62)';
          g.beginPath();
          g.ellipse(0, -8, 11, 24, 0, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.ellipse(0, 22, 9, 10, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        footprint(360, 380, -0.3, 0.95);
        footprint(318, 318, -0.4, 0.95);
        footprint(276, 256, -0.42, 0.9);
        footprint(238, 196, -0.46, 0.9);
        footprint(198, 136, -0.5, 0.85);
        footprint(160, 76, -0.52, 0.85);
        /* 一点被雨水冲淡的暗色 */
        g.fillStyle = 'rgba(92,34,26,.16)';
        g.beginPath();
        g.ellipse(250, 230, 70, 22, -0.4, 0, Math.PI * 2);
        g.fill();
      });

      const mudTex = canvasTex(128, 128, function (g, w, h) {
        const r = rng(571);
        g.fillStyle = '#1d1a12';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 320; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(92,80,52,.35)' : 'rgba(0,0,0,.35)';
          g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
        }
      });

      /* ---------- 材质 ---------- */

      const matGround = new T.MeshStandardMaterial({ map: groundTex, roughness: 0.82, metalness: 0.12 });
      const matFacade = new T.MeshStandardMaterial({ map: facadeTex, roughness: 0.92 });
      const matDarkWood = new T.MeshStandardMaterial({ color: 0x1c140c, roughness: 0.78 });
      const matWood = new T.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.72 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x4c3823, roughness: 0.68 });
      const matPlank = new T.MeshStandardMaterial({ map: plankTex, roughness: 0.8 });
      const matStone = new T.MeshStandardMaterial({ map: stoneTex, roughness: 0.7, metalness: 0.1 });
      const matStoneDark = new T.MeshStandardMaterial({ color: 0x242724, roughness: 0.8 });
      const matBrick = new T.MeshStandardMaterial({ color: 0x3c2c22, roughness: 0.94 });
      const matMud = new T.MeshStandardMaterial({ map: mudTex, roughness: 0.95 });
      const matPath = new T.MeshStandardMaterial({ map: pathMudTex, roughness: 0.52, metalness: 0.22 });
      const matWindowLit = new T.MeshBasicMaterial({ map: windowTex, toneMapped: false });
      const matWindowDark = new T.MeshBasicMaterial({ map: darkWinTex, toneMapped: false });
      const matDoor = new T.MeshStandardMaterial({ map: doorTex, roughness: 0.78 });
      const matDark = new T.MeshStandardMaterial({ color: 0x0e1114, roughness: 0.92 });
      const matPlant = new T.MeshStandardMaterial({ color: 0x2a3f2c, roughness: 0.9 });
      const matPlantDark = new T.MeshStandardMaterial({ color: 0x1b2c20, roughness: 0.92 });
      const matFlower = new T.MeshStandardMaterial({ color: 0x8a5a66, roughness: 0.86 });
      const matSoil = new T.MeshStandardMaterial({ color: 0x1c150e, roughness: 0.98 });
      const matPuddle = new T.MeshStandardMaterial({ color: 0x2e3c48, roughness: 0.08, metalness: 0.72 });
      const matLantern = new T.MeshBasicMaterial({ color: 0xffc072, toneMapped: false });
      const matLanternMetal = new T.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.5, metalness: 0.6 });
      const matScroll = new T.MeshStandardMaterial({ color: 0xc7b48a, roughness: 0.86 });
      const matScrollTie = new T.MeshStandardMaterial({ color: 0x8a2a22, roughness: 0.8 });
      const matRain = new T.MeshBasicMaterial({
        map: rainTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: T.DoubleSide,
        toneMapped: false
      });

      /* ---------- 地面、水洼与外围 ---------- */

      plane(12.4, 9.8, matGround, 0, 0, -0.2, -Math.PI / 2);
      /* 石板路（从出生点斜向院中延伸） */
      plane(2.0, 7.4, matPath, -1.1, 0.012, 0.9, -Math.PI / 2, 0, 0.18);
      /* 水洼反光 */
      [[-0.2, 1.5, 1.6, 0.9], [3.4, -0.4, 1.3, 0.8], [-2.9, -2.7, 1.2, 0.7], [1.0, -2.2, 1.0, 0.6], [4.2, 2.8, 1.1, 0.7]].forEach(function (p) {
        const m = new T.Mesh(new T.CircleGeometry(1, 20), matPuddle);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(p[2] / 2, p[3] / 2, 1);
        m.position.set(p[0], 0.008, p[1]);
        group.add(m);
      });

      /* 院墙：南、东、西 */
      box(12.6, 1.9, 0.24, matFacade, 0, 0.95, 4.75);
      box(12.8, 0.14, 0.36, matStoneDark, 0, 1.94, 4.75);
      box(0.24, 1.9, 9.4, matFacade, 6.18, 0.95, -0.2);
      box(0.36, 0.14, 9.6, matStoneDark, 6.18, 1.94, -0.2);
      box(0.24, 1.9, 5.7, matFacade, -6.18, 0.95, 1.75);
      box(0.36, 0.14, 5.9, matStoneDark, -6.18, 1.94, 1.75);
      box(0.24, 1.9, 2.6, matFacade, -6.18, 0.95, -3.2);
      box(0.36, 0.14, 2.8, matStoneDark, -6.18, 1.94, -3.2);

      /* 墙外树影与邻屋剪影 */
      [[-6.8, -2.5], [-2.5, 5.6], [2.8, 5.4], [7.0, 0.5], [-6.6, 3.2], [6.9, 3.8]].forEach(function (p, i) {
        const h = 3.2 + (i % 3) * 0.7;
        cyl(0.16, 0.24, h * 0.5, 8, matDark, p[0], h * 0.25, p[1]);
        const crown = new T.Mesh(new T.SphereGeometry(1.1 + (i % 3) * 0.25, 10, 8), matDark);
        crown.position.set(p[0], h * 0.72, p[1]);
        crown.scale.set(1.15, 0.9 + (i % 2) * 0.25, 1.05);
        group.add(crown);
      });
      box(2.4, 2.2, 1.6, matDark, -5.0, 1.1, 6.0);
      box(2.8, 1.9, 1.8, matDark, 3.2, 0.95, 6.2);

      /* ---------- 北侧：老宅立面与后门 ---------- */

      const facadeZ = -4.6;
      box(12.4, 4.5, 0.5, matFacade, 0, 2.25, facadeZ);
      /* 屋檐 */
      box(12.8, 0.2, 0.9, matDarkWood, 0, 4.6, facadeZ + 0.1);
      box(12.8, 0.12, 1.2, matDarkWood, 0, 4.74, facadeZ + 0.25);
      /* 一层底部石基 */
      box(12.4, 0.42, 0.12, matStoneDark, 0, 0.21, facadeZ + 0.26);

      /* 后门（西侧） */
      const doorX = -2.2;
      box(1.16, 2.3, 0.14, matDarkWood, doorX, 1.15, facadeZ + 0.25);
      plane(0.94, 2.06, matDoor, doorX, 1.04, facadeZ + 0.33);
      box(1.4, 0.14, 0.62, matStone, doorX, 0.07, facadeZ + 0.62);
      box(1.2, 0.08, 0.4, matStone, doorX, 0.13, facadeZ + 0.5);
      /* 门灯（微暖） */
      box(0.1, 0.16, 0.1, matLanternMetal, doorX + 0.88, 2.02, facadeZ + 0.34);
      cyl(0.075, 0.06, 0.16, 12, matLantern, doorX + 0.88, 2.0, facadeZ + 0.38);
      const doorLight = new T.PointLight(0xffb468, 2.6, 4.6, 2);
      doorLight.position.set(doorX + 0.88, 2.0, facadeZ + 0.7);
      group.add(doorLight);

      /* 主热点：书房亮灯的窗（东侧） */
      const winX = 1.75;
      box(1.66, 2.0, 0.16, matDarkWood, winX, 1.78, facadeZ + 0.26);
      plane(1.36, 1.7, matWindowLit, winX, 1.78, facadeZ + 0.35);
      box(1.8, 0.12, 0.34, matStoneDark, winX, 0.74, facadeZ + 0.32);
      box(1.7, 0.12, 0.22, matDarkWood, winX, 2.82, facadeZ + 0.28);
      /* 窗下砖砌花圃沿 = 后面花圃 */
      const winLight = new T.PointLight(0xffb860, 4.2, 6.2, 2);
      winLight.position.set(winX, 1.8, facadeZ + 1.0);
      group.add(winLight);

      /* 其他窗户与二层窗 */
      [[-4.6, 1.78, 1.3, 1.6, 0], [4.7, 1.78, 1.3, 1.6, 1], [-3.6, 3.6, 1.1, 1.3, 2], [0.6, 3.6, 1.1, 1.3, 3], [4.0, 3.6, 1.1, 1.3, 4]].forEach(function (wn) {
        box(wn[2] + 0.26, wn[3] + 0.26, 0.14, matDarkWood, wn[0], wn[1], facadeZ + 0.26);
        plane(wn[2], wn[3], matWindowDark, wn[0], wn[1], facadeZ + 0.34);
        box(wn[2] + 0.34, 0.1, 0.26, matStoneDark, wn[0], wn[1] - wn[3] / 2 - 0.1, facadeZ + 0.3);
      });
      /* 落水管 */
      cyl(0.05, 0.05, 4.3, 8, matDark, -0.15, 2.2, facadeZ + 0.32);
      cyl(0.05, 0.05, 4.3, 8, matDark, 3.35, 2.2, facadeZ + 0.32);

      /* ---------- 窗下花圃 ---------- */

      const bedX = 1.8;
      box(3.0, 0.4, 0.26, matBrick, bedX, 0.2, -3.22);
      box(3.0, 0.4, 0.26, matBrick, bedX, 0.2, -4.22);
      box(0.26, 0.4, 1.0, matBrick, bedX - 1.5, 0.2, -3.72);
      box(0.26, 0.4, 1.0, matBrick, bedX + 1.5, 0.2, -3.72);
      box(2.78, 0.34, 0.82, matSoil, bedX, 0.2, -3.72);
      /* 植物一丛丛 */
      [[0.65, -3.62, 0.34], [1.15, -3.86, 0.42], [1.75, -3.58, 0.36], [2.3, -3.84, 0.4], [2.85, -3.6, 0.32], [1.45, -3.5, 0.26], [2.55, -3.52, 0.24]].forEach(function (pl, i) {
        cyl(0.025, 0.035, 0.36 + (i % 2) * 0.12, 6, matPlantDark, pl[0], 0.56, pl[1]);
        const leaf = new T.Mesh(new T.SphereGeometry(pl[2], 10, 8), i % 3 === 0 ? matPlant : matPlantDark);
        leaf.position.set(pl[0], 0.72 + pl[2] * 0.4, pl[1]);
        leaf.scale.set(1.15, 0.85, 0.95);
        group.add(leaf);
        if (i % 2 === 0) {
          const fl = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), matFlower);
          fl.position.set(pl[0] + 0.08, 0.94 + pl[2] * 0.3, pl[1] + 0.05);
          group.add(fl);
        }
      });
      /* 花圃前一丛较高的灌木，别挡住窗台视线 */
      const bushA = new T.Mesh(new T.SphereGeometry(0.36, 10, 8), matPlantDark);
      bushA.position.set(0.45, 0.66, -3.78);
      bushA.scale.set(1.1, 0.85, 0.9);
      group.add(bushA);

      /* ---------- 西侧：柴房（yard-shed 热点） ---------- */

      const shedMinX = -6.0;
      const shedMaxX = -4.35;
      const shedMinZ = -1.9;
      const shedMaxZ = 0.7;
      const shedCX = (shedMinX + shedMaxX) / 2;
      const shedCZ = (shedMinZ + shedMaxZ) / 2;
      /* 背板、侧墙 */
      box(0.16, 2.2, shedMaxZ - shedMinZ, matPlank, shedMinX + 0.1, 1.1, shedCZ);
      box(1.65, 2.2, 0.14, matPlank, shedCX, 1.1, shedMinZ);
      box(1.65, 2.2, 0.14, matPlank, shedCX, 1.1, shedMaxZ);
      /* 前檐立柱 */
      [[shedMaxX, shedMinZ], [shedMaxX, shedMaxZ]].forEach(function (p) {
        box(0.14, 2.36, 0.14, matDarkWood, p[0], 1.18, p[1]);
        box(0.22, 0.12, 0.22, matStoneDark, p[0], 0.06, p[1]);
      });
      box(0.12, 0.14, shedMaxZ - shedMinZ, matDarkWood, shedMaxX, 2.36, shedCZ);
      /* 斜屋顶（前高后低） */
      const roof = box(2.1, 0.1, shedMaxZ - shedMinZ + 0.5, matPlank, shedCX - 0.02, 2.44, shedCZ, 0, 0, 0.1);
      roof.rotation.set(0, 0, 0.1);
      /* 屋顶压条 */
      for (let z = shedMinZ; z <= shedMaxZ + 0.01; z += 0.65) {
        box(2.14, 0.05, 0.07, matDarkWood, shedCX - 0.02, 2.5, z, 0, 0, 0.1);
      }

      /* 柴火堆（靠南侧墙） */
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 5; col++) {
          const lx = -4.72 - col * 0.2 - (row % 2 ? 0.08 : 0);
          const ly = 0.2 + row * 0.17;
          cyl(0.085, 0.09, 0.5, 8, row % 2 ? matWood : matWoodLight, lx, ly, 0.16, Math.PI / 2, 0, 0);
        }
      }
      /* 柴堆前小木凳 */
      box(0.7, 0.07, 0.34, matWoodLight, -4.8, 0.42, -0.9);
      box(0.08, 0.4, 0.3, matDarkWood, -5.1, 0.21, -0.9);
      box(0.08, 0.4, 0.3, matDarkWood, -4.5, 0.21, -0.9);
      /* 凳上摊开的麻布与藏着的画轴 */
      plane(0.46, 0.3, matMud, -4.82, 0.462, -0.9, -Math.PI / 2);
      cyl(0.045, 0.045, 0.62, 10, matScroll, -4.86, 0.5, -0.72, 0, 0, Math.PI / 2);
      cyl(0.047, 0.047, 0.08, 10, matScrollTie, -4.7, 0.5, -0.72, 0, 0, Math.PI / 2);
      cyl(0.035, 0.035, 0.06, 10, matDarkWood, -5.16, 0.5, -0.72, 0, 0, Math.PI / 2);
      cyl(0.035, 0.035, 0.06, 10, matDarkWood, -4.56, 0.5, -0.72, 0, 0, Math.PI / 2);

      /* 横梁上挂着的提灯 */
      const lantX = -5.15;
      const lantZ = -0.45;
      cyl(0.012, 0.012, 0.34, 6, matLanternMetal, lantX, 2.2, lantZ);
      cyl(0.06, 0.09, 0.06, 10, matLanternMetal, lantX, 2.02, lantZ);
      cyl(0.11, 0.09, 0.24, 12, matLantern, lantX, 1.86, lantZ);
      cyl(0.1, 0.12, 0.05, 12, matLanternMetal, lantX, 1.72, lantZ);
      /* 提灯挂绳斜拉 */
      cyl(0.008, 0.008, 0.8, 5, matLanternMetal, -5.0, 2.3, lantZ, 0, 0, 1.2);
      const shedLight = new T.PointLight(0xffb35c, 5.2, 8.0, 2);
      shedLight.position.set(lantX, 1.8, lantZ);
      group.add(shedLight);
      /* 棚内另一盏小灯在入口侧 */
      const shedFill = new T.PointLight(0xffc47a, 2.2, 5.0, 2);
      shedFill.position.set(-4.4, 2.0, 0.2);
      group.add(shedFill);

      /* 柴房外木桶与铁锹 */
      cyl(0.26, 0.3, 0.6, 12, matWood, -4.15, 0.3, -1.45);
      cyl(0.28, 0.28, 0.05, 12, matDarkWood, -4.15, 0.5, -1.45);
      cyl(0.27, 0.27, 0.05, 12, matDarkWood, -4.15, 0.14, -1.45);
      /* 靠墙木梯/铁锹 */
      box(0.06, 1.5, 0.06, matWoodLight, -4.42, 0.78, 0.86, 0, 0, 0.06);
      box(0.3, 0.02, 0.2, matStoneDark, -4.36, 1.55, 0.82, 0, 0.2, 0.1);

      /* ---------- 东侧：水缸、石凳与树 ---------- */

      /* 水缸 */
      const vatX = 4.95;
      const vatZ = -2.05;
      cyl(0.4, 0.3, 0.74, 18, matStoneDark, vatX, 0.37, vatZ);
      cyl(0.44, 0.42, 0.1, 18, matStone, vatX, 0.74, vatZ);
      const vatWater = new T.Mesh(new T.CircleGeometry(0.34, 18), matPuddle);
      vatWater.rotation.x = -Math.PI / 2;
      vatWater.position.set(vatX, 0.76, vatZ);
      group.add(vatWater);
      /* 石凳 + 青苔石景 */
      box(1.0, 0.14, 0.46, matStone, 3.1, 0.56, 2.15);
      box(0.18, 0.5, 0.38, matStoneDark, 2.72, 0.27, 2.15);
      box(0.18, 0.5, 0.38, matStoneDark, 3.48, 0.27, 2.15);
      const rock1 = new T.Mesh(new T.SphereGeometry(0.36, 10, 8), matStoneDark);
      rock1.position.set(3.95, 0.28, 2.35);
      rock1.scale.set(1.15, 0.8, 1);
      group.add(rock1);
      const rock2 = new T.Mesh(new T.SphereGeometry(0.22, 10, 8), matStone);
      rock2.position.set(3.7, 0.16, 1.95);
      rock2.scale.set(1.2, 0.7, 1);
      group.add(rock2);
      /* 院中老树（东南角） */
      cyl(0.24, 0.34, 2.4, 10, matDarkWood, 5.2, 1.2, 3.4);
      cyl(0.12, 0.18, 1.5, 8, matDarkWood, 4.7, 2.35, 3.0, 0.3, 0, 0.6);
      const crownA = new T.Mesh(new T.SphereGeometry(1.35, 12, 10), matPlantDark);
      crownA.position.set(5.0, 3.4, 3.2);
      crownA.scale.set(1.25, 0.85, 1.1);
      group.add(crownA);
      const crownB = new T.Mesh(new T.SphereGeometry(0.9, 10, 8), matPlantDark);
      crownB.position.set(3.9, 3.1, 3.1);
      crownB.scale.set(1.1, 0.8, 1);
      group.add(crownB);
      /* 树下一张石桌/石墩（东侧靠墙） */
      cyl(0.26, 0.3, 0.66, 12, matStoneDark, 5.4, 0.33, 0.8);
      cyl(0.32, 0.32, 0.08, 12, matStone, 5.4, 0.69, 0.8);

      /* 东南角草丛 */
      [[4.6, 1.9], [5.3, 2.2], [5.6, 1.4], [-5.3, 2.6], [-4.6, 3.6], [5.6, -3.6], [-5.5, -2.9]].forEach(function (g, i) {
        const tuft = new T.Mesh(new T.SphereGeometry(0.26 + (i % 2) * 0.1, 8, 6), matPlantDark);
        tuft.position.set(g[0], 0.18, g[1]);
        tuft.scale.set(1.2, 0.9, 1.1);
        group.add(tuft);
      });

      /* ---------- 雨幕（半透明平面） ---------- */

      [[0, 2.4, -1.2, 8.6, 4.6, 0.02], [-1.2, 2.5, 0.9, 8.0, 4.8, -0.04], [1.0, 2.3, -3.4, 7.0, 4.0, 0.05]].forEach(function (rp) {
        const rain = plane(rp[3], rp[4], matRain, rp[0], rp[1], rp[2], 0, 0, rp[5]);
        rain.renderOrder = 5;
      });

      /* ---------- 灯光与夜色 ---------- */

      group.add(new T.HemisphereLight(0x4a5c70, 0x0a0c0c, 0.55));
      const moon = new T.DirectionalLight(0x7f9fc4, 0.5);
      moon.position.set(-3, 8, 4);
      group.add(moon);
      /* 暖色补光让院子中心不至于全黑 */
      const fill = new T.PointLight(0xffb870, 1.8, 9.0, 2);
      fill.position.set(-1.6, 2.8, 0.8);
      group.add(fill);

      return group;
    }
  });
})(window);
