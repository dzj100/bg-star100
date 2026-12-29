/* 合议侦探 · 医疗舱 3D 场景定义 */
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
    id: 'medbay',
    bounds: { minX: -4.2, maxX: 4.2, minZ: -3.0, maxZ: 3.0, height: 3.0 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 2.55, yaw: 0, pitch: -3 },
    fog: { color: 0x08110f, density: 0.018 },
    colliders: [
      { minX: -3.55, maxX: -2.05, minZ: -3.0, maxZ: -2.3 },
      { minX: 2.0, maxX: 3.35, minZ: -3.0, maxZ: -2.3 },
      { minX: -1.35, maxX: 0.25, minZ: -3.0, maxZ: -2.5 },
      { minX: -4.2, maxX: -3.5, minZ: -1.15, maxZ: 1.5 },
      { minX: -1.5, maxX: 0.45, minZ: -1.5, maxZ: -0.62 },
      { minX: 3.4, maxX: 4.2, minZ: 0.05, maxZ: 1.15 },
      { minX: -4.2, maxX: -3.5, minZ: 2.0, maxZ: 2.9 },
      { minX: 3.6, maxX: 4.2, minZ: -2.0, maxZ: -1.0 }
    ],
    anchors: {
      'medbay-archive': { x: -2.8, y: 1.52, z: -2.28 },
      'medbay-cabinet': { x: 2.68, y: 1.44, z: -2.28 },
      'medbay-drugshelf': { x: -3.48, y: 1.42, z: 0.2 },
      'medbay-bed': { x: -0.55, y: 1.02, z: -0.62 },
      'medbay-anne': { x: 3.38, y: 1.22, z: 0.58 }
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
        const r = rng(103);
        g.fillStyle = '#7c8a84';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 700; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(230,245,238,' + (r() * 0.06).toFixed(3) + ')' : 'rgba(20,32,28,' + (r() * 0.1).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2);
        }
        for (let i = 0; i < 3; i++) {
          const x = r() * w;
          const y = r() * h;
          const rad = 30 + r() * 50;
          const gr = g.createRadialGradient(x, y, 2, x, y, rad);
          gr.addColorStop(0, 'rgba(26,44,38,.22)');
          gr.addColorStop(1, 'rgba(26,44,38,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        g.strokeStyle = 'rgba(28,42,36,.55)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, 128); g.lineTo(w, 128);
        g.moveTo(128, 0); g.lineTo(128, h);
        g.stroke();
        g.strokeStyle = 'rgba(235,248,242,.12)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(0, 131); g.lineTo(w, 131);
        g.moveTo(131, 0); g.lineTo(131, h);
        g.stroke();
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(4, 3);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(117);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#aeb9ae');
        gr.addColorStop(0.55, '#96a59d');
        gr.addColorStop(0.56, '#47645e');
        gr.addColorStop(1, '#324d48');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(26,42,38,.42)';
        g.fillRect(0, 140, w, 10);
        g.fillStyle = 'rgba(232,244,238,.18)';
        g.fillRect(0, 150, w, 4);
        for (let i = 0; i < 240; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)';
          g.fillRect(r() * w, r() * h, 2 + r() * 12, 1 + r() * 3);
        }
        g.strokeStyle = 'rgba(20,32,28,.38)';
        g.lineWidth = 2;
        for (let x = 0; x <= w; x += 170) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 140); g.stroke();
        }
        for (let i = 0; i < 5; i++) {
          const x = 20 + r() * (w - 40);
          const len = 24 + r() * 60;
          const g2 = g.createLinearGradient(0, 150, 0, 150 + len);
          g2.addColorStop(0, 'rgba(16,30,26,.28)');
          g2.addColorStop(1, 'rgba(16,30,26,0)');
          g.fillStyle = g2;
          g.fillRect(x, 150, 2 + r() * 5, len);
        }
      });

      const archiveLabelTex = canvasTex(512, 96, function (g, w, h) {
        g.fillStyle = '#1e3a34';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#8fb4a8';
        g.lineWidth = 4;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#dcece4';
        g.font = 'bold 40px sans-serif';
        g.fillText('病历档案', 28, 64);
        g.fillStyle = '#9cc6b8';
        g.font = 'bold 22px monospace';
        g.fillText('RECORDS', 320, 60);
      });

      const cabinetTex = canvasTex(400, 560, function (g, w, h) {
        g.fillStyle = '#d5ddd5';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#7d928a';
        g.lineWidth = 10;
        g.strokeRect(8, 8, w - 16, h - 16);
        /* 上半玻璃柜 */
        g.fillStyle = '#b8cbc4';
        g.fillRect(26, 26, w - 52, 250);
        g.fillStyle = 'rgba(90,150,138,.22)';
        g.fillRect(34, 34, w - 68, 234);
        g.strokeStyle = '#6f8981';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(w / 2, 26); g.lineTo(w / 2, 276);
        g.stroke();
        /* 药瓶剪影 */
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 2 ? '#d9b46a' : '#8fb7aa';
          g.fillRect(46 + i * 52, 196 - (i % 3) * 24, 30, 70 + (i % 3) * 24);
          g.fillStyle = '#f0ece0';
          g.fillRect(52 + i * 52, 216 - (i % 3) * 24, 18, 20);
        }
        /* 绿色十字 */
        g.fillStyle = '#3f9c7c';
        g.fillRect(170, 60, 60, 18);
        g.fillRect(191, 39, 18, 60);
        g.fillStyle = '#2f5e54';
        g.font = 'bold 30px sans-serif';
        g.fillText('药 柜', 148, 330);
        /* 下半抽屉与密码锁 */
        g.fillStyle = '#c3cec6';
        g.fillRect(26, 360, w - 52, 170);
        g.strokeStyle = '#7d928a';
        g.lineWidth = 4;
        g.strokeRect(26, 360, w - 52, 170);
        /* 三位拨轮锁 */
        g.fillStyle = '#2a3330';
        g.fillRect(142, 398, 116, 44);
        for (let i = 0; i < 3; i++) {
          g.fillStyle = '#c9d4cd';
          g.fillRect(154 + i * 34, 406, 24, 28);
          g.fillStyle = '#39443f';
          g.fillRect(163 + i * 34, 412, 4, 16);
        }
        /* 便签 */
        g.save();
        g.translate(272, 388);
        g.rotate(0.08);
        g.fillStyle = '#efe5b8';
        g.fillRect(0, 0, 84, 70);
        g.fillStyle = 'rgba(56,48,32,.72)';
        for (let i = 0; i < 4; i++) {
          g.fillRect(10, 14 + i * 13, 62 - i * 8, 4);
        }
        g.restore();
        g.fillStyle = '#8a6a3c';
        g.beginPath();
        g.arc(w / 2, 355, 7, 0, Math.PI * 2);
        g.fill();
      });

      const medSignTex = canvasTex(768, 128, function (g, w, h) {
        g.fillStyle = '#18302b';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#6f9f92';
        g.lineWidth = 6;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = '#3f9c7c';
        g.fillRect(28, 44, 40, 12);
        g.fillRect(42, 30, 12, 40);
        g.fillStyle = '#e1efe8';
        g.font = 'bold 52px sans-serif';
        g.fillText('医疗舱', 92, 84);
        g.fillStyle = '#8fc2b1';
        g.font = 'bold 26px monospace';
        g.fillText('MEDBAY / L1', 300, 78);
        g.fillStyle = '#c9a45a';
        g.font = '18px monospace';
        g.fillText('O2 + MED', 620, 78);
      });

      const exitSignTex = canvasTex(640, 112, function (g, w, h) {
        g.fillStyle = '#16221f';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#6f8f86';
        g.lineWidth = 3;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#e3efe9';
        g.font = 'bold 38px sans-serif';
        g.fillText('L1 · 中央控制室', 30, 68);
        g.fillStyle = '#63e6b8';
        g.font = 'bold 22px monospace';
        g.fillText('EXIT', 510, 64);
      });

      const chartTex = canvasTex(256, 336, function (g, w, h) {
        const r = rng(131);
        g.fillStyle = '#e3e4d6';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#557d72';
        g.fillRect(0, 0, w, 42);
        g.fillStyle = '#eef2ea';
        g.font = 'bold 24px sans-serif';
        g.fillText('病历摘要', 18, 30);
        g.strokeStyle = 'rgba(48,62,56,.35)';
        g.lineWidth = 2;
        for (let y = 64; y < h - 30; y += 26) {
          g.beginPath(); g.moveTo(18, y); g.lineTo(w - 18, y); g.stroke();
        }
        for (let y = 76; y < h - 30; y += 26) {
          g.fillStyle = 'rgba(48,62,56,.5)';
          g.fillRect(26, y, 40 + r() * 150, 5);
        }
        g.fillStyle = 'rgba(160,44,32,.8)';
        g.font = 'bold 18px sans-serif';
        g.fillText('N-317', 164, h - 14);
      });

      const handWashTex = canvasTex(256, 336, function (g, w, h) {
        g.fillStyle = '#d7e2dc';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#4f7e72';
        g.lineWidth = 6;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = '#2f5e54';
        g.font = 'bold 30px sans-serif';
        g.fillText('七步洗手法', 26, 58);
        for (let i = 0; i < 7; i++) {
          const col = i % 3;
          const row = Math.floor(i / 3);
          g.fillStyle = 'rgba(79,126,114,.25)';
          g.beginPath();
          g.arc(62 + col * 66, 132 + row * 78, 24, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#4f7e72';
          g.font = 'bold 22px monospace';
          g.fillText(String(i + 1), 56 + col * 66, 140 + row * 78);
        }
        g.fillStyle = '#5c776e';
        g.font = '16px sans-serif';
        g.fillText('每次接触药品前后', 34, 310);
      });

      const mirrorTex = canvasTex(128, 192, function (g, w, h) {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#b7cfc8');
        gr.addColorStop(0.45, '#6f8e88');
        gr.addColorStop(1, '#3f5b56');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(240,250,246,.18)';
        g.beginPath();
        g.moveTo(0, 24); g.lineTo(w, 70); g.lineTo(w, 96); g.lineTo(0, 50);
        g.closePath();
        g.fill();
      });

      const badgeTex = canvasTex(192, 128, function (g, w, h) {
        g.fillStyle = '#e8e4d2';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#47645e';
        g.fillRect(0, 0, w, 28);
        g.fillStyle = '#eef2e8';
        g.font = 'bold 16px sans-serif';
        g.fillText('零号避难所', 12, 20);
        g.fillStyle = '#8a9a90';
        g.beginPath(); g.arc(48, 74, 24, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#59695f';
        g.beginPath(); g.arc(48, 68, 13, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#3f4a42';
        g.font = 'bold 20px sans-serif';
        g.fillText('阿宁', 86, 72);
        g.font = '13px monospace';
        g.fillStyle = 'rgba(63,74,66,.72)';
        g.fillText('N-317', 86, 98);
      });

      const noteTex = canvasTex(160, 112, function (g, w, h) {
        g.fillStyle = '#e9e2c8';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(96,82,54,.4)';
        g.lineWidth = 2;
        for (let y = 24; y < h - 10; y += 18) {
          g.beginPath(); g.moveTo(12, y); g.lineTo(w - 12, y); g.stroke();
        }
        g.fillStyle = 'rgba(64,54,36,.7)';
        g.font = 'bold 18px sans-serif';
        g.fillText('借 条', 58, 22);
      });

      const labelPlateTex = function (text) {
        return canvasTex(192, 48, function (g, w, h) {
          g.fillStyle = '#d9d3ba';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#7a8a82';
          g.lineWidth = 3;
          g.strokeRect(2, 2, w - 4, h - 4);
          g.fillStyle = '#33423c';
          g.font = 'bold 24px sans-serif';
          g.fillText(text, 14, 32);
        });
      };

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.86, metalness: 0.14 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.12 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x2a3a36, roughness: 0.94, metalness: 0.1 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x7f8c88, roughness: 0.48, metalness: 0.68 });
      const matDark = new T.MeshStandardMaterial({ color: 0x26322f, roughness: 0.72, metalness: 0.4 });
      const matRust = new T.MeshStandardMaterial({ color: 0x6d4a36, roughness: 0.86, metalness: 0.3 });
      const matCabinet = new T.MeshStandardMaterial({ color: 0xbcc7bf, roughness: 0.62, metalness: 0.32 });
      const matWhite = new T.MeshStandardMaterial({ color: 0xd7ded4, roughness: 0.82, metalness: 0.06 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd6cfb6, roughness: 0.92, metalness: 0.02 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x8a9b93, roughness: 0.96, metalness: 0.02 });
      const matSheet = new T.MeshStandardMaterial({ color: 0xe2e7dd, roughness: 0.94, metalness: 0.02 });
      const matBlanket = new T.MeshStandardMaterial({ color: 0x6a8f85, roughness: 0.96, metalness: 0.02 });
      const matWood = new T.MeshStandardMaterial({ color: 0x7b5c3e, roughness: 0.84, metalness: 0.06 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.44, metalness: 0.8 });
      const matGlass = new T.MeshStandardMaterial({ color: 0x6aa79a, roughness: 0.16, metalness: 0.4, transparent: true, opacity: 0.5 });
      const matLiquid = new T.MeshStandardMaterial({ color: 0xd8e8ce, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.75 });
      const matHazard = new T.MeshStandardMaterial({ color: 0xb98e34, roughness: 0.7, metalness: 0.25 });
      const matColdGlow = new T.MeshBasicMaterial({ color: 0xe2f7f1, toneMapped: false });
      const matGreenGlow = new T.MeshBasicMaterial({ color: 0x5fe0b2, toneMapped: false });
      const matRedGlow = new T.MeshBasicMaterial({ color: 0xff5745, toneMapped: false });
      const matAmberGlow = new T.MeshBasicMaterial({ color: 0xffb45c, toneMapped: false });
      const matArchiveLabel = new T.MeshBasicMaterial({ map: archiveLabelTex, toneMapped: false });
      const matCabinetFace = new T.MeshBasicMaterial({ map: cabinetTex });
      const matMedSign = new T.MeshBasicMaterial({ map: medSignTex, toneMapped: false });
      const matExitSign = new T.MeshBasicMaterial({ map: exitSignTex, toneMapped: false });
      const matChart = new T.MeshBasicMaterial({ map: chartTex });
      const matHandWash = new T.MeshBasicMaterial({ map: handWashTex });
      const matMirror = new T.MeshStandardMaterial({ map: mirrorTex, roughness: 0.12, metalness: 0.7 });
      const matBadge = new T.MeshBasicMaterial({ map: badgeTex });
      const matNote = new T.MeshBasicMaterial({ map: noteTex });

      /* ---------- 房间外壳 ---------- */

      plane(8.4, 6.0, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(8.4, 6.0, matCeil, 0, 3.0, 0, Math.PI / 2);
      box(8.56, 3.0, 0.16, matWall, 0, 1.5, -3.08);
      box(8.56, 3.0, 0.16, matWall, 0, 1.5, 3.08);
      box(0.16, 3.0, 6.32, matWall, -4.28, 1.5, 0);
      box(0.16, 3.0, 6.32, matWall, 4.28, 1.5, 0);

      box(8.2, 0.12, 0.05, matDark, 0, 0.09, -2.98);
      box(8.2, 0.12, 0.05, matDark, 0, 0.09, 2.98);
      box(0.05, 0.12, 5.9, matDark, -4.18, 0.09, 0);
      box(0.05, 0.12, 5.9, matDark, 4.18, 0.09, 0);

      for (let i = 0; i < 3; i++) {
        box(8.4, 0.12, 0.16, matDark, 0, 2.9, -2.0 + i * 2.0);
      }
      cyl(0.055, 0.055, 8.0, 10, matSteel, 0, 2.78, -2.9, 0, 0, Math.PI / 2);
      cyl(0.045, 0.045, 8.0, 8, matRust, 0, 2.68, 2.9, 0, 0, Math.PI / 2);

      /* 吸顶灯 */
      [[-1.8, -0.7], [1.7, -0.4], [-0.1, 1.9]].forEach(function (p) {
        box(1.34, 0.06, 0.28, matDark, p[0], 2.94, p[1]);
        box(1.2, 0.02, 0.18, matColdGlow, p[0], 2.9, p[1]);
      });

      const hemi = new T.HemisphereLight(0xd2e7e0, 0x0e1614, 0.72);
      group.add(hemi);
      const lightA = new T.PointLight(0xdcf2eb, 15, 11, 2);
      lightA.position.set(-1.8, 2.8, -0.7);
      group.add(lightA);
      const lightB = new T.PointLight(0xdcf2eb, 14, 11, 2);
      lightB.position.set(1.7, 2.8, -0.4);
      group.add(lightB);
      const lightC = new T.PointLight(0xcfe8e0, 11, 10, 2);
      lightC.position.set(-0.1, 2.8, 1.9);
      group.add(lightC);

      /* ---------- 北墙左侧：病历档案柜 ---------- */

      box(1.5, 2.05, 0.64, matCabinet, -2.8, 1.025, -2.68);
      plane(1.3, 0.22, matArchiveLabel, -2.8, 2.16, -2.35);
      /* 下两层抽屉 */
      box(1.36, 0.42, 0.04, matSteel, -2.8, 0.34, -2.35);
      box(1.36, 0.42, 0.04, matSteel, -2.8, 0.82, -2.35);
      box(0.46, 0.16, 0.05, matDark, -3.05, 0.34, -2.32);
      box(0.46, 0.16, 0.05, matDark, -3.05, 0.82, -2.32);
      plane(0.4, 0.12, matArchiveLabel, -3.05, 0.34, -2.29);
      plane(0.4, 0.12, matArchiveLabel, -3.05, 0.82, -2.29);
      /* 上层双门档案柜 */
      box(0.66, 1.06, 0.04, matCabinet, -3.13, 1.57, -2.35);
      box(0.66, 1.06, 0.04, matCabinet, -2.47, 1.57, -2.35);
      box(0.04, 0.16, 0.05, matBrass, -2.84, 1.56, -2.31);
      box(0.04, 0.16, 0.05, matBrass, -2.76, 1.56, -2.31);
      plane(0.34, 0.12, matArchiveLabel, -3.13, 1.9, -2.32);
      plane(0.34, 0.12, matArchiveLabel, -2.47, 1.9, -2.32);
      /* 柜顶卷宗与纸箱 */
      box(0.56, 0.16, 0.42, matPaper, -3.12, 2.13, -2.68, 0, 0.12);
      box(0.48, 0.12, 0.38, matCloth, -3.1, 2.27, -2.68, 0, -0.06);
      box(0.34, 0.24, 0.32, matRust, -2.32, 2.17, -2.7, 0, 0.08);
      /* 柜边病历夹 */
      box(0.05, 0.5, 0.34, matPaper, -3.56, 0.7, -2.6, 0, 0, 0.06);
      /* 地面文件框 */
      box(0.62, 0.34, 0.44, matDark, -2.05, 0.17, -2.05, 0, 0.18);
      box(0.52, 0.28, 0.36, matPaper, -2.04, 0.41, -2.05, 0, -0.12);

      /* ---------- 北墙中央：洗手池、镜子、标识 ---------- */

      box(1.3, 0.82, 0.52, matCabinet, -0.55, 0.41, -2.74);
      box(1.38, 0.07, 0.58, matWhite, -0.55, 0.85, -2.72);
      box(0.62, 0.06, 0.38, matDark, -0.55, 0.87, -2.68);
      box(0.5, 0.03, 0.28, matSteel, -0.55, 0.875, -2.68);
      cyl(0.025, 0.025, 0.26, 10, matSteel, -0.55, 0.98, -2.92);
      cyl(0.025, 0.025, 0.16, 10, matSteel, -0.55, 1.1, -2.84, Math.PI / 2);
      box(0.08, 0.26, 0.04, matCabinet, -1.02, 1.06, -2.94);
      box(0.04, 0.1, 0.04, matGreenGlow, -1.02, 1.03, -2.9);
      plane(0.86, 0.74, matMirror, -0.55, 1.68, -2.995);
      box(0.92, 0.04, 0.05, matSteel, -0.55, 2.08, -2.97);
      box(0.92, 0.04, 0.05, matSteel, -0.55, 1.28, -2.97);
      plane(1.7, 0.3, matMedSign, -0.55, 2.46, -2.99);
      plane(0.5, 0.66, matHandWash, 0.85, 1.72, -2.99);
      plane(0.46, 0.6, matChart, 1.62, 1.72, -2.99);
      box(0.04, 0.64, 0.04, matSteel, 1.62, 1.74, -2.98);
      /* 洗手池下方小垃圾桶 */
      cyl(0.14, 0.12, 0.36, 14, matSteel, 0.02, 0.18, -2.18);
      box(0.86, 0.012, 1.3, matCloth, -0.55, 0.012, -2.3);

      /* ---------- 北墙右侧：药柜 ---------- */

      box(1.3, 1.9, 0.56, matCabinet, 2.68, 0.95, -2.6);
      plane(1.2, 1.72, matCabinetFace, 2.68, 0.98, -2.315);
      box(1.36, 0.06, 0.6, matWhite, 2.68, 1.93, -2.6);
      box(0.12, 0.18, 0.06, matDark, 2.2, 1.02, -2.29);
      box(0.05, 0.07, 0.02, matAmberGlow, 2.2, 1.05, -2.25);
      /* 柜顶药箱 */
      box(0.52, 0.28, 0.38, matWhite, 2.42, 2.1, -2.62, 0, 0.08);
      box(0.16, 0.05, 0.02, matRedGlow, 2.42, 2.11, -2.42, 0, 0.08);
      box(0.05, 0.16, 0.02, matRedGlow, 2.42, 2.11, -2.42, 0, 0.08);
      box(0.44, 0.22, 0.34, matRust, 3.0, 2.07, -2.66, 0, -0.1);
      /* 药柜旁墙上挂表 */
      cyl(0.16, 0.16, 0.04, 20, matDark, 3.62, 2.26, -2.99, Math.PI / 2);
      cyl(0.135, 0.135, 0.02, 20, matWhite, 3.62, 2.26, -2.96, Math.PI / 2);
      box(0.012, 0.08, 0.012, matDark, 3.62, 2.29, -2.94, 0, 0, 0.2);
      box(0.012, 0.1, 0.012, matDark, 3.64, 2.26, -2.94, 0, 0, 1.3);
      const cabinetGlow = new T.PointLight(0x9fe8d0, 2.2, 3.2, 2);
      cabinetGlow.position.set(2.68, 1.5, -2.0);
      group.add(cabinetGlow);

      /* ---------- 西墙：药品架 ---------- */

      const shelfZ0 = -1.1;
      const shelfZ1 = 1.4;
      box(0.08, 2.0, shelfZ1 - shelfZ0, matDark, -4.12, 1.0, 0.15);
      [-1.06, 1.36].forEach(function (z) {
        box(0.4, 2.0, 0.08, matDark, -3.98, 1.0, z);
      });
      [0.35, 0.85, 1.35, 1.85].forEach(function (y) {
        box(0.44, 0.05, shelfZ1 - shelfZ0, matSteel, -3.98, y, 0.15);
      });
      plane(2.44, 0.16, labelPlateTex('镇静剂 · 消炎药'), -3.75, 1.58, 0.15, 0, Math.PI / 2);
      /* 药瓶与药盒 */
      const bottleCols = [matAmberGlow, matWhite, matGreenGlow, matCabinet, matGlass, matRust];
      const rB = rng(151);
      for (let row = 0; row < 4; row++) {
        const yBase = [0.375, 0.875, 1.375, 1.875][row];
        const count = 7;
        for (let i = 0; i < count; i++) {
          const z = shelfZ0 + 0.2 + i * 0.34 + (rB() - 0.5) * 0.05;
          const kind = Math.floor(rB() * 3);
          if (kind === 0) {
            const h = 0.14 + rB() * 0.12;
            cyl(0.045, 0.045, h, 10, bottleCols[Math.floor(rB() * bottleCols.length)], -3.82, yBase + h / 2, z);
            cyl(0.03, 0.035, 0.03, 10, matWhite, -3.82, yBase + h + 0.015, z);
          } else if (kind === 1) {
            const h = 0.12 + rB() * 0.1;
            box(0.22, h, 0.16, bottleCols[Math.floor(rB() * bottleCols.length)], -3.84, yBase + h / 2, z, 0, (rB() - 0.5) * 0.2);
          } else {
            const h = 0.2 + rB() * 0.08;
            cyl(0.065, 0.065, h, 12, rB() > 0.5 ? matGlass : matWhite, -3.8, yBase + h / 2, z);
            box(0.03, 0.07, 0.08, matPaper, -3.72, yBase + h * 0.55, z);
          }
        }
      }
      /* 架顶空纸箱 */
      box(0.36, 0.26, 0.44, matPaper, -3.9, 2.06, -0.72, 0, 0.06);
      box(0.32, 0.2, 0.36, matPaper, -3.94, 2.04, 0.92, 0, -0.08);

      /* ---------- 中央：观察床与输液架 ---------- */

      const bedX0 = -1.45;
      const bedX1 = 0.4;
      const bedZ0 = -1.45;
      const bedZ1 = -0.68;
      const bedCZ = (bedZ0 + bedZ1) / 2;
      [bedX0, bedX1].forEach(function (x) {
        box(0.05, 0.72, 0.05, matSteel, x, 0.36, bedZ0 + 0.06);
        box(0.05, 0.72, 0.05, matSteel, x, 0.36, bedZ1 - 0.06);
        box(0.05, 0.08, bedZ1 - bedZ0, matSteel, x, 0.46, bedCZ);
        box(0.05, 0.05, bedZ1 - bedZ0, matSteel, x, 0.82, bedCZ);
        for (let i = 0; i < 4; i++) {
          box(0.025, 0.34, 0.025, matSteel, x, 0.66, bedZ0 + 0.1 + i * 0.19);
        }
      });
      box(bedX1 - bedX0, 0.06, 0.05, matSteel, (bedX0 + bedX1) / 2, 0.36, bedZ0);
      box(bedX1 - bedX0, 0.06, 0.05, matSteel, (bedX0 + bedX1) / 2, 0.36, bedZ1);
      box(bedX1 - bedX0, 0.05, 0.05, matSteel, (bedX0 + bedX1) / 2, 0.86, bedZ0);
      box(bedX1 - bedX0, 0.05, 0.05, matSteel, (bedX0 + bedX1) / 2, 0.86, bedZ1);
      box(1.78, 0.14, 0.66, matSheet, -0.525, 0.6, bedCZ);
      box(0.74, 0.05, 0.56, matBlanket, -0.12, 0.7, bedCZ);
      box(0.72, 0.03, 0.54, matSheet, -0.1, 0.73, bedCZ);
      box(0.5, 0.1, 0.4, matWhite, -1.08, 0.71, bedCZ);
      /* 枕边的借条 */
      plane(0.2, 0.14, matNote, -0.86, 0.685, -0.92, -Math.PI / 2, 0, 0.22);
      /* 床边输液架 */
      cyl(0.2, 0.22, 0.04, 16, matDark, 0.66, 0.025, -1.2);
      cyl(0.022, 0.022, 1.72, 10, matSteel, 0.66, 0.86, -1.2);
      cyl(0.015, 0.015, 0.34, 8, matSteel, 0.66, 1.72, -1.2, 0, 0, Math.PI / 2);
      box(0.04, 0.2, 0.04, matSteel, 0.52, 1.62, -1.2);
      box(0.12, 0.2, 0.05, matGlass, 0.52, 1.42, -1.2);
      box(0.08, 0.12, 0.035, matLiquid, 0.52, 1.4, -1.2);
      cyl(0.008, 0.008, 0.62, 8, matPaper, 0.52, 1.05, -1.18);
      /* 床侧小圆凳 */
      cyl(0.17, 0.17, 0.05, 16, matDark, 0.32, 0.46, -0.25);
      cyl(0.035, 0.045, 0.44, 10, matSteel, 0.32, 0.23, -0.25);
      /* 隔帘轨道与被拉开的隔帘 */
      cyl(0.018, 0.018, 2.7, 8, matSteel, -0.55, 2.28, -1.72, 0, 0, Math.PI / 2);
      cyl(0.018, 0.018, 1.3, 8, matSteel, 0.8, 2.28, -1.07, Math.PI / 2);
      box(0.04, 1.9, 0.6, matCloth, -1.78, 1.3, -1.2, 0, 0, 0.04);
      for (let i = 0; i < 4; i++) {
        box(0.05, 1.86, 0.02, matSheet, -1.78 + (i - 1.5) * 0.07, 1.3, -1.48 + i * 0.12);
      }

      /* ---------- 西墙南段：洗手台与杂物 ---------- */

      box(0.66, 0.86, 0.86, matCabinet, -3.88, 0.43, 2.45);
      box(0.72, 0.06, 0.92, matWhite, -3.87, 0.89, 2.45);
      box(0.46, 0.05, 0.56, matDark, -3.88, 0.91, 2.45);
      box(0.36, 0.025, 0.44, matSteel, -3.88, 0.915, 2.45);
      cyl(0.02, 0.02, 0.24, 8, matSteel, -4.05, 1.04, 2.45);
      cyl(0.02, 0.02, 0.18, 8, matSteel, -3.96, 1.14, 2.45, Math.PI / 2);
      plane(0.7, 0.9, matMirror, -4.185, 1.7, 2.45, 0, Math.PI / 2, 0);
      box(0.04, 0.06, 0.82, matSteel, -4.16, 2.18, 2.45);
      box(0.04, 0.06, 0.82, matSteel, -4.16, 1.22, 2.45);
      box(0.04, 0.94, 0.06, matSteel, -4.16, 1.7, 2.06);
      box(0.04, 0.94, 0.06, matSteel, -4.16, 1.7, 2.84);
      box(0.04, 0.4, 0.18, matPaper, -4.1, 1.34, 2.9);
      box(0.04, 0.44, 0.2, matCloth, -4.1, 1.32, 2.02);
      /* 拖把桶 */
      cyl(0.16, 0.14, 0.34, 14, matSteel, -3.62, 0.17, 1.78);
      cyl(0.018, 0.018, 1.2, 8, matWood, -3.58, 0.72, 1.78, 0, 0, 0.12);
      const sinkLight = new T.PointLight(0xbfe8dc, 2.0, 3.2, 2);
      sinkLight.position.set(-3.6, 1.8, 2.45);
      group.add(sinkLight);

      /* ---------- 东墙：遗物盒桌与药品冷藏柜 ---------- */

      box(0.74, 0.06, 1.06, matWhite, 3.78, 0.85, 0.6);
      box(0.64, 0.78, 0.94, matCabinet, 3.8, 0.4, 0.6);
      box(0.74, 0.04, 0.05, matSteel, 3.4, 0.88, 0.08);
      box(0.74, 0.04, 0.05, matSteel, 3.4, 0.88, 1.12);
      /* 遗物盒 */
      box(0.44, 0.18, 0.34, matWood, 3.78, 0.97, 0.58);
      box(0.46, 0.05, 0.36, matWood, 3.78, 1.1, 0.43, -0.95);
      plane(0.3, 0.14, matBadge, 3.55, 0.92, 0.58, 0, -Math.PI / 2, 0);
      box(0.03, 0.14, 0.2, matRedGlow, 3.62, 1.0, 0.7);
      /* 旁边小相框/旧水杯 */
      box(0.16, 0.22, 0.03, matDark, 3.62, 0.99, 0.98, 0, 0.2);
      const badgeLight = new T.PointLight(0xffe1b0, 2.4, 3.2, 2);
      badgeLight.position.set(3.2, 1.35, 0.55);
      group.add(badgeLight);

      /* 药品冷藏柜 */
      box(0.6, 1.85, 0.96, matWhite, 3.9, 0.925, -1.5);
      plane(0.84, 1.6, matGlass, 3.59, 0.94, -1.5, 0, -Math.PI / 2, 0);
      box(0.56, 0.05, 0.9, matSteel, 3.87, 0.6, -1.5);
      box(0.56, 0.05, 0.9, matSteel, 3.87, 1.2, -1.5);
      box(0.3, 0.16, 0.24, matWhite, 3.86, 0.72, -1.18);
      cyl(0.04, 0.04, 0.12, 10, matGlass, 3.82, 0.71, -1.72);
      cyl(0.04, 0.04, 0.12, 10, matGlass, 3.82, 0.71, -1.56);
      box(0.05, 0.24, 0.1, matDark, 3.57, 1.36, -1.03);
      box(0.025, 0.1, 0.06, matGreenGlow, 3.54, 1.42, -1.03);
      const fridgeGlow = new T.PointLight(0x9be0d6, 2.0, 3.0, 2);
      fridgeGlow.position.set(3.2, 1.2, -1.45);
      group.add(fridgeGlow);
      /* 东墙医用气体接口与挂图 */
      box(0.08, 0.34, 0.46, matSteel, 4.16, 1.52, -0.35);
      cyl(0.05, 0.05, 0.08, 12, matGreenGlow, 4.1, 1.58, -0.46, 0, 0, Math.PI / 2);
      cyl(0.05, 0.05, 0.08, 12, matAmberGlow, 4.1, 1.58, -0.24, 0, 0, Math.PI / 2);
      box(0.04, 0.3, 0.42, matPaper, 4.16, 1.86, 1.55);

      /* ---------- 南墙：出口门与候诊椅 ---------- */

      box(1.34, 0.12, 0.14, matSteel, 0, 2.22, 2.96);
      box(0.12, 2.22, 0.14, matSteel, -0.67, 1.11, 2.96);
      box(0.12, 2.22, 0.14, matSteel, 0.67, 1.11, 2.96);
      box(1.12, 2.1, 0.08, matSteel, 0, 1.05, 2.98);
      plane(0.44, 0.86, matGlass, 0, 1.42, 2.93);
      box(0.26, 0.05, 0.04, matGreenGlow, 0, 2.34, 2.93);
      plane(1.0, 0.18, matExitSign, 0, 2.52, 2.94, 0, Math.PI);
      box(1.0, 0.03, 0.1, matHazard, 0, 0.015, 2.86);
      cyl(0.03, 0.03, 0.14, 10, matSteel, 0.38, 1.02, 2.92, Math.PI / 2);
      const doorLight = new T.PointLight(0xbfe2d7, 5.5, 6, 2);
      doorLight.position.set(0, 2.5, 2.5);
      group.add(doorLight);

      /* 候诊长椅 */
      box(1.5, 0.08, 0.44, matCloth, 2.45, 0.46, 2.72);
      box(1.5, 0.42, 0.08, matCloth, 2.45, 0.72, 2.93);
      [[1.8], [3.1]].forEach(function (p) {
        box(0.06, 0.46, 0.4, matSteel, p[0], 0.23, 2.72);
      });
      box(1.46, 0.03, 0.08, matSteel, 2.45, 0.86, 2.94);
      /* 门口消毒液架 */
      cyl(0.035, 0.035, 0.2, 10, matGlass, 1.02, 1.18, 2.92);
      box(0.16, 0.05, 0.12, matSteel, 1.02, 1.06, 2.94);

      /* ---------- 顶部与角落细节 ---------- */

      box(0.1, 0.24, 0.7, matSteel, -4.14, 2.5, 0.2);
      cyl(0.04, 0.04, 0.9, 8, matSteel, 0.6, 2.66, 2.9, 0, 0, Math.PI / 2);
      box(0.14, 0.2, 0.08, matDark, -4.14, 2.4, 2.86);
      box(0.06, 0.06, 0.04, matRedGlow, -4.1, 2.4, 2.82);
      /* 地面角落阴影与医疗废料盒 */
      box(0.42, 0.32, 0.42, matRust, 3.82, 0.16, -2.55);
      box(0.36, 0.06, 0.36, matSteel, 3.82, 0.35, -2.55);

      return group;
    }
  });
})(window);
