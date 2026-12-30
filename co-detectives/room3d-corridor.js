/* 合议侦探 · 二楼走廊 3D 场景定义 */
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
    id: 'corridor',
    bounds: { minX: -5.6, maxX: 5.6, minZ: -1.75, maxZ: 1.75, height: 3.0 },
    eyeHeight: 1.6,
    spawn: { x: -4.7, z: 0.55, yaw: -78, pitch: -3 },
    fog: { color: 0x100c08, density: 0.022 },
    colliders: [
      { minX: -3.15, maxX: -2.0, minZ: -1.75, maxZ: -1.35 },
      { minX: 1.05, maxX: 1.55, minZ: -1.75, maxZ: -1.15 },
      { minX: 2.9, maxX: 4.6, minZ: 1.2, maxZ: 1.75 },
      { minX: -0.2, maxX: 0.5, minZ: 1.25, maxZ: 1.75 },
      { minX: 4.95, maxX: 5.6, minZ: -1.75, maxZ: 1.75 }
    ],
    anchors: {
      'corridor-photo': { x: -2.55, y: 1.55, z: -1.62 },
      'corridor-rack': { x: 1.3, y: 1.05, z: -1.28 },
      'corridor-carpet': { x: 3.7, y: 0.8, z: 0.25 }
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

      const floorTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(171);
        g.fillStyle = '#2a1d13';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) {
          g.fillStyle = 'rgba(0,0,0,.4)';
          g.fillRect(0, y + 30, w, 2);
          const off = (y / 32) % 2 ? 64 : 0;
          g.fillStyle = 'rgba(0,0,0,.32)';
          g.fillRect(off, y, 2, 30);
          g.fillRect((off + 128) % w, y, 2, 30);
        }
        for (let i = 0; i < 520; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(130,92,54,' + (r() * 0.12).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.18).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 2);
        }
        /* 木地板反光 */
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, 'rgba(180,140,90,.06)');
        gr.addColorStop(0.5, 'rgba(180,140,90,.0)');
        gr.addColorStop(1, 'rgba(180,140,90,.05)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(7, 2.1);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(179);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#3b3428');
        gr.addColorStop(0.5, '#342d22');
        gr.addColorStop(0.51, '#2b1d12');
        gr.addColorStop(1, '#1a110a');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(186,148,94,.08)';
        g.lineWidth = 1.2;
        for (let x = 14; x < w; x += 30) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.5); g.stroke();
        }
        for (let i = 0; i < 180; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,230,190,.025)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        const baseY = h * 0.5;
        g.fillStyle = '#24170e';
        g.fillRect(0, baseY, w, h - baseY);
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, baseY); g.lineTo(w, baseY); g.stroke();
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, baseY); g.lineTo(x, h); g.stroke();
        }
        for (let x = 14; x < w; x += 128) {
          g.strokeStyle = 'rgba(116,80,44,.34)';
          g.lineWidth = 2;
          g.strokeRect(x, baseY + 14, 100, h - baseY - 38);
        }
        g.fillStyle = 'rgba(12,8,5,.6)';
        g.fillRect(0, h - 18, w, 18);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(5, 1);

      const runnerTex = canvasTex(1024, 144, function (g, w, h) {
        const r = rng(191);
        g.fillStyle = '#6a2b24';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#b08a5a';
        g.lineWidth = 8;
        g.strokeRect(6, 6, w - 12, h - 12);
        g.strokeStyle = '#3f1a14';
        g.lineWidth = 3;
        g.strokeRect(16, 16, w - 32, h - 32);
        for (let x = 26; x < w - 26; x += 38) {
          g.fillStyle = 'rgba(214,180,120,.28)';
          g.beginPath();
          g.moveTo(x, h / 2);
          g.lineTo(x + 16, h / 2 - 18);
          g.lineTo(x + 32, h / 2);
          g.lineTo(x + 16, h / 2 + 18);
          g.closePath();
          g.fill();
          g.fillStyle = 'rgba(46,18,14,.55)';
          g.beginPath(); g.arc(x + 16, h / 2, 5, 0, Math.PI * 2); g.fill();
        }
        for (let i = 0; i < 900; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(240,210,170,.045)' : 'rgba(0,0,0,.14)';
          g.fillRect(r() * w, r() * h, 2 + r() * 5, 1 + r() * 2);
        }
      });

      const windowTex = canvasTex(256, 512, function (g, w, h) {
        const r = rng(199);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#0a1420');
        gr.addColorStop(0.6, '#132335');
        gr.addColorStop(1, '#1a2c2a');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(5,12,14,.85)';
        for (let i = 0; i < 10; i++) {
          g.beginPath();
          g.ellipse(r() * w, h * 0.4 + r() * h * 0.55, 40 + r() * 70, 60 + r() * 90, 0, 0, Math.PI * 2);
          g.fill();
        }
        const lamp = g.createRadialGradient(w * 0.3, h * 0.72, 2, w * 0.3, h * 0.72, 70);
        lamp.addColorStop(0, 'rgba(255,198,112,.5)');
        lamp.addColorStop(1, 'rgba(255,198,112,0)');
        g.fillStyle = lamp;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(175,214,238,.34)';
        g.lineWidth = 1.2;
        for (let i = 0; i < 200; i++) {
          const x = r() * w;
          const y = r() * h;
          const len = 10 + r() * 30;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - len * 0.22, y + len);
          g.stroke();
        }
        g.fillStyle = 'rgba(195,228,246,.36)';
        for (let i = 0; i < 50; i++) {
          g.beginPath();
          g.arc(r() * w, r() * h, 0.8 + r() * 1.5, 0, Math.PI * 2);
          g.fill();
        }
        /* 窗棂 */
        g.strokeStyle = '#181009';
        g.lineWidth = 10;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 5;
        g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        for (let y = h / 5; y < h; y += h / 5) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        }
        g.strokeStyle = 'rgba(96,68,42,.55)';
        g.lineWidth = 2;
        g.strokeRect(9, 9, w - 18, h - 18);
      });

      const portraitTex = canvasTex(256, 320, function (g, w, h) {
        /* 泛黄的全家福 */
        g.fillStyle = '#4a3a24';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#b39c72';
        g.fillRect(14, 14, w - 28, h - 28);
        const gr = g.createLinearGradient(0, 14, 0, h - 14);
        gr.addColorStop(0, '#c7b088');
        gr.addColorStop(1, '#8a7452');
        g.fillStyle = gr;
        g.fillRect(22, 22, w - 44, h - 44);
        g.fillStyle = 'rgba(56,42,26,.62)';
        g.fillRect(22, h - 88, w - 44, 66);
        /* 人物剪影：庄主与少年等 */
        function figure(x, base, scale, headR) {
          g.fillStyle = 'rgba(38,28,18,.86)';
          g.beginPath();
          g.arc(x, base - 96 * scale, headR, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.ellipse(x, base - 44 * scale, 28 * scale, 54 * scale, 0, 0, Math.PI * 2);
          g.fill();
        }
        figure(76, 258, 1.0, 20);
        figure(132, 268, 0.72, 15);
        figure(178, 254, 0.95, 19);
        /* 边框与手印高光 */
        g.strokeStyle = '#2c1d10';
        g.lineWidth = 10;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.strokeStyle = 'rgba(255,240,210,.35)';
        g.lineWidth = 2;
        g.strokeRect(16, 16, w - 32, h - 32);
        g.fillStyle = 'rgba(225,215,195,.16)';
        g.beginPath();
        g.ellipse(150, 160, 24, 30, 0.2, 0, Math.PI * 2);
        g.fill();
        /* 相框玻璃反光 */
        g.strokeStyle = 'rgba(255,255,255,.12)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(40, 30); g.lineTo(110, 30); g.stroke();
      });

      const smallArtTex = canvasTex(192, 256, function (g, w, h) {
        g.fillStyle = '#3a2a1a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#232d1e';
        g.fillRect(12, 12, w - 24, h - 24);
        g.fillStyle = '#182215';
        g.beginPath();
        g.moveTo(12, h - 24);
        g.lineTo(60, 100);
        g.lineTo(100, 150);
        g.lineTo(140, 90);
        g.lineTo(w - 12, h - 60);
        g.lineTo(w - 12, h - 24);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(200,190,150,.16)';
        g.fillRect(12, 12, w - 24, 30);
        g.strokeStyle = '#9c7a40';
        g.lineWidth = 6;
        g.strokeRect(8, 8, w - 16, h - 16);
      });

      const endWindowTex = canvasTex(320, 512, function (g, w, h) {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#162433');
        gr.addColorStop(0.6, '#2a3c4a');
        gr.addColorStop(1, '#3a4c52');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 透进来的微光 */
        const lamp = g.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.45, 220);
        lamp.addColorStop(0, 'rgba(255,222,170,.5)');
        lamp.addColorStop(1, 'rgba(255,222,170,0)');
        g.fillStyle = lamp;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(190,220,240,.32)';
        g.lineWidth = 1.4;
        const r = rng(211);
        for (let i = 0; i < 160; i++) {
          const x = r() * w;
          const y = r() * h;
          const len = 12 + r() * 36;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - len * 0.2, y + len);
          g.stroke();
        }
        g.strokeStyle = '#181009';
        g.lineWidth = 12;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
        g.moveTo(0, h / 3); g.lineTo(w, h / 3);
        g.moveTo(0, h * 2 / 3); g.lineTo(w, h * 2 / 3);
        g.stroke();
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.14 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.04 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x16100b, roughness: 0.95 });
      const matWood = new T.MeshStandardMaterial({ color: 0x3a2515, roughness: 0.6, metalness: 0.12 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x1e130b, roughness: 0.72, metalness: 0.12 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x5a3b24, roughness: 0.66 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb28b48, roughness: 0.38, metalness: 0.82 });
      const matLeather = new T.MeshStandardMaterial({ color: 0x4a2b1c, roughness: 0.78 });
      const matLeatherDark = new T.MeshStandardMaterial({ color: 0x2c1a11, roughness: 0.84 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x232833, roughness: 0.96 });
      const matClothLight = new T.MeshStandardMaterial({ color: 0x5a5648, roughness: 0.96 });
      const matWoodPole = new T.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.7 });
      const matRunner = new T.MeshStandardMaterial({ map: runnerTex, roughness: 0.96 });
      const matWindow = new T.MeshBasicMaterial({ map: windowTex, toneMapped: false });
      const matEndWindow = new T.MeshBasicMaterial({ map: endWindowTex, toneMapped: false });
      const matPortrait = new T.MeshStandardMaterial({ map: portraitTex, roughness: 0.78 });
      const matArt = new T.MeshStandardMaterial({ map: smallArtTex, roughness: 0.84 });
      const matLampGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matCurtain = new T.MeshStandardMaterial({ color: 0x40301f, roughness: 0.96 });
      const matPlant = new T.MeshStandardMaterial({ color: 0x2e4430, roughness: 0.9 });
      const matPot = new T.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.88 });

      /* ---------- 房间外壳 ---------- */

      plane(11.2, 3.5, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(11.2, 3.5, matCeil, 0, 3.0, 0, Math.PI / 2);
      box(11.36, 3.0, 0.16, matWall, 0, 1.5, -1.83);
      box(11.36, 3.0, 0.16, matWall, 0, 1.5, 1.83);
      box(0.16, 3.0, 3.66, matWall, -5.68, 1.5, 0);
      box(0.16, 3.0, 3.66, matWall, 5.68, 1.5, 0);

      /* 踢脚线、腰线与顶角线 */
      box(11.1, 0.14, 0.07, matWoodDark, 0, 0.07, -1.74);
      box(11.1, 0.14, 0.07, matWoodDark, 0, 0.07, 1.74);
      box(11.1, 0.08, 0.07, matWoodDark, 0, 1.38, -1.74);
      box(11.1, 0.08, 0.07, matWoodDark, 0, 1.38, 1.74);
      box(11.1, 0.12, 0.12, matWoodDark, 0, 2.94, -1.7);
      box(11.1, 0.12, 0.12, matWoodDark, 0, 2.94, 1.7);

      /* 顶部木梁 */
      [-4.4, -2.8, -1.2, 0.4, 2.0, 3.6].forEach(function (x) {
        box(0.2, 0.18, 3.5, matWoodDark, x, 2.9, 0);
      });

      /* 走廊红地毯 */
      plane(9.6, 1.12, matRunner, 0.15, 0.014, 0.25, -Math.PI / 2);

      /* ---------- 北墙：画像、木门、壁灯 ---------- */

      /* 北墙护墙装饰门框（书房/客房/尽头门） */
      [[-4.05, '门'], [2.85, '门'], [-0.6, '门']].forEach(function (p) {
        box(0.14, 2.2, 0.1, matWood, p[0], 1.1, -1.68);
        box(0.86, 2.26, 0.12, matWoodDark, p[0], 1.13, -1.69);
        box(0.14, 2.2, 0.1, matWood, p[0] + 0.9, 1.1, -1.68);
        box(0.72, 2.06, 0.06, matWood, p[0] + 0.45, 1.06, -1.6);
        box(0.56, 0.82, 0.05, matWoodLight, p[0] + 0.45, 1.52, -1.57);
        box(0.56, 0.7, 0.05, matWoodLight, p[0] + 0.45, 0.58, -1.57);
        cyl(0.045, 0.045, 0.06, 12, matBrass, p[0] + 0.74, 1.06, -1.54, Math.PI / 2);
      });
      /* 书房门牌 */
      plane(0.3, 0.12, canvasTex(128, 48, function (g, w, h) {
        g.fillStyle = '#2c1e12';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#b28b48';
        g.lineWidth = 3;
        g.strokeRect(2, 2, w - 4, h - 4);
        g.fillStyle = '#e4d2a8';
        g.font = 'bold 24px serif';
        g.textAlign = 'center';
        g.fillText('书 房', w / 2, 32);
      }), -4.02, 2.28, -1.62);

      /* 主热点：墙上全家福（北墙偏西） */
      const photoCX = -2.55;
      box(0.94, 1.16, 0.07, matWoodDark, photoCX, 1.92, -1.7);
      plane(0.8, 1.0, matPortrait, photoCX, 1.92, -1.65);
      box(0.9, 0.05, 0.12, matBrass, photoCX, 2.5, -1.68);
      box(0.9, 0.05, 0.12, matBrass, photoCX, 1.34, -1.68);
      /* 相框下长凳 */
      box(1.0, 0.08, 0.42, matWoodLight, photoCX, 0.48, -1.52);
      box(0.9, 0.06, 0.34, matClothLight, photoCX, 0.54, -1.5);
      box(0.08, 0.44, 0.08, matWoodDark, photoCX - 0.42, 0.24, -1.56);
      box(0.08, 0.44, 0.08, matWoodDark, photoCX + 0.42, 0.24, -1.56);
      box(0.08, 0.44, 0.08, matWoodDark, photoCX - 0.42, 0.24, -1.38);
      box(0.08, 0.44, 0.08, matWoodDark, photoCX + 0.42, 0.24, -1.38);

      /* 其他装饰画 */
      [[-1.72, 1.85, 0.62, 0.82], [0.25, 1.9, 0.7, 0.92], [4.35, 1.88, 0.72, 0.95]].forEach(function (p) {
        box(p[2] + 0.1, p[3] + 0.12, 0.06, matWoodDark, p[0], p[1], -1.7);
        plane(p[2], p[3], matArt, p[0], p[1], -1.66);
      });

      /* 壁灯（北墙） */
      [-3.4, -1.2, 1.05, 3.1].forEach(function (x) {
        box(0.1, 0.22, 0.08, matBrass, x, 1.92, -1.69);
        cyl(0.09, 0.075, 0.18, 12, matLampGlow, x, 1.98, -1.58);
        cyl(0.12, 0.03, 0.08, 12, matBrass, x, 2.12, -1.58);
        const l = new T.PointLight(0xffb96e, 2.8, 5.2, 2);
        l.position.set(x, 2.02, -1.42);
        group.add(l);
      });

      /* 主热点：雨伞架（北墙中段） */
      const rackX = 1.3;
      const rackZ = -1.4;
      cyl(0.22, 0.26, 0.62, 16, matWoodDark, rackX, 0.31, rackZ);
      cyl(0.255, 0.255, 0.07, 16, matBrass, rackX, 0.6, rackZ);
      cyl(0.2, 0.24, 0.05, 16, matWoodDark, rackX, 0.05, rackZ);
      /* 几把湿伞 */
      [[-0.08, 0.06, 0.18, -0.12], [0.09, -0.05, -0.16, 0.1], [0.02, 0.1, -0.08, -0.16]].forEach(function (u, i) {
        cyl(0.035, 0.05, 0.94, 8, i === 2 ? matClothLight : matCloth, rackX + u[0], 0.98, rackZ + u[1], u[2], 0, u[3]);
        cyl(0.018, 0.018, 0.18, 6, matBrass, rackX + u[0] + u[2] * 0.4, 1.52, rackZ + u[1] - u[3] * 0.6, u[2], 0, u[3]);
        cyl(0.06, 0.06, 0.03, 10, matCloth, rackX + u[0] + u[2] * 0.5, 1.5, rackZ + u[1] - u[3] * 0.7, u[2], 0, u[3]);
      });
      /* 一把干的长柄伞 */
      const dryX = rackX + 0.17;
      const dryZ = rackZ + 0.12;
      cyl(0.042, 0.055, 1.02, 8, matClothLight, dryX, 1.02, dryZ, -0.2, 0, 0.17);
      cyl(0.02, 0.02, 0.26, 8, matWoodPole, dryX + 0.08, 1.62, dryZ - 0.1, -0.36, 0, 0.2);
      const handle = new T.Mesh(new T.TorusGeometry(0.07, 0.022, 8, 14, Math.PI), matBrass);
      handle.position.set(dryX + 0.14, 1.76, dryZ - 0.16);
      handle.rotation.set(0.4, 0, Math.PI / 2);
      group.add(handle);

      /* ---------- 南墙：连排雨窗与窗台 ---------- */

      const winXs = [-2.65, 0.05, 2.75];
      winXs.forEach(function (x, i) {
        box(1.94, 2.2, 0.12, matWoodDark, x, 1.62, 1.71);
        plane(1.64, 1.94, matWindow, x, 1.62, 1.64);
        box(2.04, 0.1, 0.24, matWood, x, 0.58, 1.62);
        box(1.98, 0.12, 0.12, matWoodDark, x, 2.76, 1.66);
        /* 窗台小盆栽 / 花瓶 */
        if (i === 0) {
          cyl(0.08, 0.06, 0.15, 10, matPot, x + 0.55, 0.72, 1.62);
          cyl(0.02, 0.025, 0.34, 6, matPlant, x + 0.55, 0.96, 1.62);
          const c1 = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), matPlant);
          c1.position.set(x + 0.55, 1.16, 1.62);
          c1.scale.set(1.1, 0.9, 0.8);
          group.add(c1);
        }
        if (i === 1) {
          cyl(0.09, 0.07, 0.2, 10, matPot, x - 0.5, 0.75, 1.62);
          cyl(0.02, 0.02, 0.4, 6, matPlant, x - 0.5, 1.02, 1.62);
          const c2 = new T.Mesh(new T.SphereGeometry(0.2, 10, 8), matPlant);
          c2.position.set(x - 0.5, 1.3, 1.56);
          c2.scale.set(1.2, 0.9, 0.8);
          group.add(c2);
        }
        const wl = new T.PointLight(0x84b2d6, 2.6, 5.6, 2);
        wl.position.set(x, 1.65, 1.2);
        group.add(wl);
      });
      /* 窗间与窗边落地帘 */
      [-3.75, -1.32, 1.42, 4.06].forEach(function (x) {
        box(0.24, 2.4, 0.12, matCurtain, x, 1.58, 1.62);
        box(0.3, 0.16, 0.16, matCurtain, x, 2.76, 1.6);
      });

      /* 南墙窗下长椅与茶几（东段） */
      box(1.56, 0.1, 0.46, matWoodLight, 3.75, 0.46, 1.42);
      box(1.46, 0.08, 0.38, matLeather, 3.75, 0.54, 1.42);
      box(0.1, 0.46, 0.1, matWoodDark, 3.02, 0.24, 1.46);
      box(0.1, 0.46, 0.1, matWoodDark, 4.48, 0.24, 1.46);
      box(0.1, 0.46, 0.1, matWoodDark, 3.02, 0.24, 1.24);
      box(0.1, 0.46, 0.1, matWoodDark, 4.48, 0.24, 1.24);
      /* 小圆桌 + 花瓶（南墙中段） */
      cyl(0.3, 0.34, 0.05, 16, matWoodLight, 0.15, 0.58, 1.45);
      cyl(0.04, 0.05, 0.5, 10, matWoodDark, 0.15, 0.3, 1.45);
      cyl(0.2, 0.24, 0.04, 16, matWoodDark, 0.15, 0.03, 1.45);
      cyl(0.09, 0.07, 0.24, 12, matPot, 0.15, 0.72, 1.45);
      const flower = new T.Mesh(new T.SphereGeometry(0.19, 10, 8), matPlant);
      flower.position.set(0.15, 0.96, 1.45);
      flower.scale.set(1.15, 0.85, 0.9);
      group.add(flower);
      /* 南墙西段皮扶手椅 */
      box(0.68, 0.42, 0.66, matLeather, -1.95, 0.34, 1.38);
      box(0.6, 0.14, 0.58, matLeatherDark, -1.95, 0.58, 1.38);
      box(0.72, 0.72, 0.16, matLeatherDark, -1.95, 0.84, 1.7, 0.12, 0, 0);
      box(0.16, 0.56, 0.64, matLeatherDark, -2.36, 0.64, 1.38);
      box(0.16, 0.56, 0.64, matLeatherDark, -1.54, 0.64, 1.38);
      /* 南墙窗下小边几 */
      cyl(0.2, 0.22, 0.04, 14, matWoodLight, -2.95, 0.52, 1.4);
      cyl(0.03, 0.04, 0.5, 8, matWoodDark, -2.95, 0.27, 1.4);

      /* ---------- 东端：走廊尽头的玻璃门与帘 ---------- */

      box(1.7, 2.5, 0.14, matWoodDark, 5.58, 1.3, 0.05, 0, 0, 0);
      const endZ = 0.05;
      plane(1.2, 1.9, matEndWindow, 5.52, 1.35, endZ, 0, -Math.PI / 2);
      box(1.36, 0.12, 0.16, matWood, 5.5, 2.38, endZ);
      box(0.16, 2.2, 0.16, matWood, 5.5, 1.28, endZ - 0.68);
      box(0.16, 2.2, 0.16, matWood, 5.5, 1.28, endZ + 0.68);
      /* 尽头两侧垂帘 */
      box(0.24, 2.3, 0.5, matCurtain, 5.42, 1.45, endZ - 0.86);
      box(0.24, 2.3, 0.5, matCurtain, 5.42, 1.45, endZ + 0.86);
      /* 尽头小几与烛灯 */
      box(0.5, 0.06, 1.1, matWoodLight, 5.05, 0.76, endZ);
      cyl(0.05, 0.07, 0.22, 10, matBrass, 5.02, 0.9, endZ - 0.3);
      cyl(0.06, 0.06, 0.16, 10, matLampGlow, 5.02, 1.1, endZ - 0.3);
      const endLight = new T.PointLight(0xffc884, 4.0, 6.5, 2);
      endLight.position.set(4.98, 1.2, endZ);
      group.add(endLight);

      /* ---------- 西端：入口门与壁灯（出生点身后） ---------- */

      box(1.3, 2.3, 0.12, matWoodDark, -5.58, 1.15, 0);
      box(1.1, 2.1, 0.06, matWood, -5.52, 1.08, 0);
      box(0.7, 0.86, 0.05, matWoodLight, -5.48, 1.52, 0);
      box(0.7, 0.72, 0.05, matWoodLight, -5.48, 0.58, 0);
      const startLight = new T.PointLight(0xffb870, 2.6, 5.2, 2);
      startLight.position.set(-4.9, 2.05, 0.5);
      group.add(startLight);

      /* ---------- 顶部吊灯与雨夜氛围 ---------- */

      group.add(new T.HemisphereLight(0x8d8272, 0x0d0906, 0.4));
      [-1.8, 0.8, 3.4].forEach(function (x) {
        cyl(0.015, 0.015, 0.3, 6, matWoodDark, x, 2.76, 0.1);
        cyl(0.2, 0.28, 0.16, 14, matBrass, x, 2.58, 0.1);
        cyl(0.12, 0.16, 0.14, 12, matLampGlow, x, 2.5, 0.1);
        const l = new T.PointLight(0xffcc92, 3.2, 5.8, 2);
        l.position.set(x, 2.46, 0.1);
        group.add(l);
      });

      /* 走廊尽头的花盆装饰（避免尽头显得空） */
      cyl(0.2, 0.24, 0.42, 14, matPot, 4.55, 0.21, -1.4);
      const bush = new T.Mesh(new T.SphereGeometry(0.32, 12, 10), matPlant);
      bush.position.set(4.55, 0.68, -1.4);
      bush.scale.set(1.1, 0.9, 1);
      group.add(bush);

      return group;
    }
  });
})(window);
