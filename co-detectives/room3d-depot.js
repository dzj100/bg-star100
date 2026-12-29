/* 合议侦探 · 物资库 3D 场景定义 */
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
    id: 'depot',
    bounds: { minX: -5.2, maxX: 5.2, minZ: -4.2, maxZ: 4.2, height: 3.4 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 3.45, yaw: 0, pitch: -4 },
    fog: { color: 0x070b0f, density: 0.017 },
    colliders: [
      { minX: -4.35, maxX: -2.65, minZ: 1.5, maxZ: 2.3 },
      { minX: 2.85, maxX: 4.75, minZ: 0.65, maxZ: 1.85 },
      { minX: -5.2, maxX: -4.35, minZ: -3.2, maxZ: -0.4 },
      { minX: 4.0, maxX: 5.2, minZ: -3.8, maxZ: -0.8 },
      { minX: -1.6, maxX: 2.2, minZ: -4.2, maxZ: -3.55 },
      { minX: -4.4, maxX: -3.0, minZ: -4.2, maxZ: -3.45 }
    ],
    anchors: {
      'depot-body': { x: -3.55, y: 0.95, z: 1.92 },
      'depot-door': { x: -5.02, y: 1.42, z: 2.55 },
      'depot-belt': { x: -3.15, y: 0.74, z: 1.98 },
      'depot-rations': { x: 3.65, y: 1.38, z: 1.9 },
      'depot-shelves': { x: 3.98, y: 1.7, z: -1.8 },
      'depot-hatch': { x: -2.55, y: 0.95, z: -2.65 },
      'depot-parts': { x: -3.7, y: 1.14, z: -3.42 }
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
        const r = rng(211);
        g.fillStyle = '#3c4245';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 820; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(220,232,238,' + (r() * 0.05).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.15).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
        }
        for (let i = 0; i < 5; i++) {
          const x = r() * w;
          const y = r() * h;
          const rad = 24 + r() * 52;
          const gr = g.createRadialGradient(x, y, 2, x, y, rad);
          gr.addColorStop(0, 'rgba(8,12,14,.36)');
          gr.addColorStop(1, 'rgba(8,12,14,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        g.strokeStyle = 'rgba(8,12,14,.5)';
        g.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
          let x = r() * w;
          let y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 4; k++) {
            x += (r() - 0.5) * 46;
            y += (r() - 0.5) * 40;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(0,0,0,.38)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 128); g.lineTo(w, 128);
        g.moveTo(128, 0); g.lineTo(128, h);
        g.stroke();
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(5, 4);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(223);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#3a4750');
        gr.addColorStop(0.6, '#2e3940');
        gr.addColorStop(1, '#1d2529');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 压型钢板竖棱 */
        for (let x = 0; x < w; x += 32) {
          g.fillStyle = 'rgba(255,255,255,.045)';
          g.fillRect(x + 2, 0, 6, h);
          g.fillStyle = 'rgba(0,0,0,.28)';
          g.fillRect(x + 18, 0, 8, h);
        }
        g.fillStyle = 'rgba(16,22,25,.5)';
        g.fillRect(0, 180, w, 14);
        for (let i = 0; i < 240; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(220,235,240,.03)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 9, 1 + r() * 4);
        }
        for (let i = 0; i < 4; i++) {
          const x = 20 + r() * (w - 80);
          const y = 120 + r() * 90;
          const rad = 14 + r() * 26;
          const gr2 = g.createRadialGradient(x, y, 2, x, y, rad);
          gr2.addColorStop(0, 'rgba(108,68,42,.5)');
          gr2.addColorStop(1, 'rgba(108,68,42,0)');
          g.fillStyle = gr2;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
      });

      const hazardTex = canvasTex(128, 32, function (g, w, h) {
        g.fillStyle = '#15181a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c69a36';
        for (let x = -32; x < w + 32; x += 32) {
          g.beginPath();
          g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0);
          g.closePath();
          g.fill();
        }
      });
      hazardTex.wrapS = hazardTex.wrapT = T.RepeatWrapping;
      hazardTex.repeat.set(2, 1);

      const doorTex = canvasTex(320, 576, function (g, w, h) {
        g.fillStyle = '#46555c';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1c2529';
        g.lineWidth = 12;
        g.strokeRect(8, 8, w - 16, h - 16);
        /* 加强筋 */
        g.fillStyle = 'rgba(18,26,30,.55)';
        g.fillRect(26, 116, w - 52, 16);
        g.fillRect(26, 388, w - 52, 16);
        g.fillRect(26, 512, w - 52, 12);
        /* 观察窗 */
        g.fillStyle = '#0d1518';
        g.fillRect(58, 148, w - 116, 208);
        g.strokeStyle = '#73858c';
        g.lineWidth = 8;
        g.strokeRect(58, 148, w - 116, 208);
        g.fillStyle = 'rgba(126,154,164,.16)';
        g.beginPath();
        g.moveTo(70, 180); g.lineTo(w - 76, 152); g.lineTo(w - 76, 182); g.lineTo(70, 214);
        g.closePath();
        g.fill();
        /* 窗内铁丝网 */
        g.strokeStyle = 'rgba(130,152,158,.5)';
        g.lineWidth = 2;
        for (let i = -200; i < 240; i += 22) {
          g.beginPath(); g.moveTo(62, 152 + i); g.lineTo(w - 62, 152 + i + 180); g.stroke();
          g.beginPath(); g.moveTo(w - 62, 152 + i); g.lineTo(62, 152 + i + 180); g.stroke();
        }
        /* 门闩位与警示牌 */
        g.fillStyle = '#c69a36';
        g.fillRect(42, 456, w - 84, 34);
        g.fillStyle = '#1a1a15';
        g.font = 'bold 22px sans-serif';
        g.fillText('应急破拆 · 外圈', 84, 480);
        g.fillStyle = 'rgba(12,18,20,.7)';
        g.font = 'bold 20px monospace';
        g.fillText('L2 DEPOT', 108, 72);
      });

      const windowTex = canvasTex(256, 200, function (g, w, h) {
        g.fillStyle = '#0c1417';
        g.fillRect(0, 0, w, h);
        const gr = g.createRadialGradient(w * 0.65, h * 0.4, 6, w * 0.65, h * 0.4, 120);
        gr.addColorStop(0, 'rgba(150,186,194,.28)');
        gr.addColorStop(1, 'rgba(150,186,194,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(142,164,170,.5)';
        g.lineWidth = 2;
        for (let i = -200; i < 280; i += 20) {
          g.beginPath(); g.moveTo(0, i); g.lineTo(w, i + 200); g.stroke();
          g.beginPath(); g.moveTo(w, i); g.lineTo(0, i + 200); g.stroke();
        }
        g.fillStyle = 'rgba(12,18,20,.55)';
        g.fillRect(0, 0, w, 10);
        g.fillRect(0, h - 10, w, 10);
        g.fillRect(0, 0, 10, h);
        g.fillRect(w - 10, 0, 10, h);
      });

      const signTex = canvasTex(768, 112, function (g, w, h) {
        g.fillStyle = '#172126';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#6d848c';
        g.lineWidth = 5;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#dce8ec';
        g.font = 'bold 46px sans-serif';
        g.fillText('物资库 · L2', 28, 74);
        g.fillStyle = '#9bb4bc';
        g.font = 'bold 22px monospace';
        g.fillText('SUPPLY DEPOT', 360, 68);
        g.fillStyle = '#c69a36';
        g.font = 'bold 20px monospace';
        g.fillText('O2 / RATION', 590, 68);
      });

      const exitSignTex = canvasTex(640, 112, function (g, w, h) {
        g.fillStyle = '#141d21';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#5f757d';
        g.lineWidth = 3;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#dce8ec';
        g.font = 'bold 36px sans-serif';
        g.fillText('A-02 · 物资库门', 28, 68);
        g.fillStyle = '#63e6b8';
        g.font = 'bold 22px monospace';
        g.fillText('LOCKED', 492, 64);
      });

      const crateTex = canvasTex(256, 192, function (g, w, h) {
        const r = rng(239);
        g.fillStyle = '#6d5a3e';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 30; i++) {
          g.fillStyle = i % 2 ? 'rgba(38,28,16,.16)' : 'rgba(210,186,140,.1)';
          g.fillRect(0, i * 7, w, 2 + r() * 2);
        }
        g.strokeStyle = '#3c2f1e';
        g.lineWidth = 10;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.beginPath();
        g.moveTo(10, 10); g.lineTo(w - 10, h - 10);
        g.moveTo(w - 10, 10); g.lineTo(10, h - 10);
        g.stroke();
        g.fillStyle = '#d9cba6';
        g.fillRect(58, 68, 140, 56);
        g.fillStyle = '#3a3020';
        g.font = 'bold 26px sans-serif';
        g.fillText('配给箱', 84, 104);
        g.font = '15px monospace';
        g.fillText('RATION L1', 84, 118);
      });

      const crateLabelTex = canvasTex(256, 192, function (g, w, h) {
        const r = rng(251);
        g.fillStyle = '#7a6848';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) {
          g.fillStyle = i % 2 ? 'rgba(42,32,18,.14)' : 'rgba(220,196,150,.08)';
          g.fillRect(0, i * 8, w, 2 + r() * 2);
        }
        g.strokeStyle = '#40321f';
        g.lineWidth = 10;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = '#cfc09a';
        g.fillRect(66, 80, 124, 40);
        g.fillStyle = '#3a3020';
        g.font = 'bold 24px sans-serif';
        g.fillText('备 件', 104, 108);
      });

      const hatchTex = canvasTex(256, 224, function (g, w, h) {
        const r = rng(263);
        g.fillStyle = '#3d4446';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1a2022';
        g.lineWidth = 12;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.strokeStyle = 'rgba(200,214,218,.14)';
        g.lineWidth = 2;
        for (let x = 24; x < w - 20; x += 24) {
          g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 18, h - 20); g.stroke();
          g.beginPath(); g.moveTo(x + 18, 20); g.lineTo(x, h - 20); g.stroke();
        }
        /* 锈迹与刮痕 */
        for (let i = 0; i < 5; i++) {
          const x = r() * w;
          const y = r() * h;
          const rad = 18 + r() * 34;
          const gr = g.createRadialGradient(x, y, 2, x, y, rad);
          gr.addColorStop(0, 'rgba(122,72,38,.62)');
          gr.addColorStop(1, 'rgba(122,72,38,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        g.strokeStyle = 'rgba(226,236,238,.5)';
        g.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
          const x = 30 + r() * 150;
          const y = 30 + r() * 130;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 24 + r() * 44, y + (r() - 0.5) * 18);
          g.stroke();
        }
        g.fillStyle = '#c69a36';
        g.fillRect(14, 14, 96, 24);
        g.fillStyle = '#1b1a13';
        g.font = 'bold 15px sans-serif';
        g.fillText('检修口', 30, 32);
      });

      const rackLabelTex = function (text) {
        return canvasTex(256, 64, function (g, w, h) {
          g.fillStyle = '#c9c2a6';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#6a7a80';
          g.lineWidth = 4;
          g.strokeRect(2, 2, w - 4, h - 4);
          g.fillStyle = '#263439';
          g.font = 'bold 32px sans-serif';
          g.fillText(text, 16, 44);
        });
      };

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.16 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.86, metalness: 0.3 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x1a2226, roughness: 0.94, metalness: 0.12 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x596569, roughness: 0.56, metalness: 0.64 });
      const matDark = new T.MeshStandardMaterial({ color: 0x1f282c, roughness: 0.74, metalness: 0.42 });
      const matRust = new T.MeshStandardMaterial({ color: 0x6d4630, roughness: 0.9, metalness: 0.26 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.44, metalness: 0.8 });
      const matCrate = new T.MeshStandardMaterial({ map: crateTex, roughness: 0.88, metalness: 0.04 });
      const matCratePlain = new T.MeshStandardMaterial({ color: 0x7a6646, roughness: 0.9, metalness: 0.04 });
      const matCrateLabel = new T.MeshStandardMaterial({ map: crateLabelTex, roughness: 0.88, metalness: 0.04 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd1c7ab, roughness: 0.92, metalness: 0.02 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x5b5346, roughness: 0.96, metalness: 0.02 });
      const matJacket = new T.MeshStandardMaterial({ color: 0x3f4c52, roughness: 0.92, metalness: 0.04 });
      const matTrouser = new T.MeshStandardMaterial({ color: 0x232a2f, roughness: 0.94, metalness: 0.04 });
      const matSkin = new T.MeshStandardMaterial({ color: 0xb9a48e, roughness: 0.86, metalness: 0.02 });
      const matBlood = new T.MeshStandardMaterial({ color: 0x4a1512, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.78 });
      const matTank = new T.MeshStandardMaterial({ color: 0x3f7d86, roughness: 0.46, metalness: 0.55 });
      const matTankBand = new T.MeshStandardMaterial({ color: 0xd2d9d4, roughness: 0.6, metalness: 0.3 });
      const matHatch = new T.MeshStandardMaterial({ map: hatchTex, roughness: 0.78, metalness: 0.42 });
      const matDoor = new T.MeshStandardMaterial({ map: doorTex, roughness: 0.68, metalness: 0.48 });
      const matWindow = new T.MeshBasicMaterial({ map: windowTex });
      const matSign = new T.MeshBasicMaterial({ map: signTex, toneMapped: false });
      const matExitSign = new T.MeshBasicMaterial({ map: exitSignTex, toneMapped: false });
      const matHazard = new T.MeshStandardMaterial({ map: hazardTex, roughness: 0.72, metalness: 0.26 });
      const matLane = new T.MeshStandardMaterial({ color: 0xa9862f, roughness: 0.9, metalness: 0.05, transparent: true, opacity: 0.55 });
      const matColdGlow = new T.MeshBasicMaterial({ color: 0xe4f4ff, toneMapped: false });
      const matRedGlow = new T.MeshBasicMaterial({ color: 0xff5542, toneMapped: false });
      const matGreenGlow = new T.MeshBasicMaterial({ color: 0x63e6b8, toneMapped: false });
      const matAmberGlow = new T.MeshBasicMaterial({ color: 0xffb45c, toneMapped: false });
      const matWhite = new T.MeshBasicMaterial({ color: 0xe3e6d8 });

      /* ---------- 房间外壳 ---------- */

      plane(10.4, 8.4, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(10.4, 8.4, matCeil, 0, 3.4, 0, Math.PI / 2);
      box(10.56, 3.4, 0.16, matWall, 0, 1.7, -4.28);
      box(10.56, 3.4, 0.16, matWall, 0, 1.7, 4.28);
      box(0.16, 3.4, 8.72, matWall, -5.28, 1.7, 0);
      box(0.16, 3.4, 8.72, matWall, 5.28, 1.7, 0);

      box(10.1, 0.12, 0.06, matDark, 0, 0.1, -4.18);
      box(10.1, 0.12, 0.06, matDark, 0, 0.1, 4.18);
      box(0.06, 0.12, 8.1, matDark, -5.18, 0.1, 0);
      box(0.06, 0.12, 8.1, matDark, 5.18, 0.1, 0);

      /* 地面通道标线 */
      box(0.14, 0.012, 6.6, matLane, -1.55, 0.012, 0.4);
      box(0.14, 0.012, 6.6, matLane, 1.55, 0.012, 0.4);
      box(2.0, 0.012, 0.14, matLane, -0.55, 0.012, -2.9);
      box(7.6, 0.012, 0.16, matHazard, 0, 0.012, 2.55);

      /* 顶部横梁与管线 */
      for (let i = 0; i < 4; i++) {
        box(10.4, 0.16, 0.2, matDark, 0, 3.24, -3.0 + i * 2.0);
      }
      cyl(0.09, 0.09, 9.4, 12, matRust, 0, 2.9, -4.0, 0, 0, Math.PI / 2);
      cyl(0.06, 0.06, 9.4, 10, matSteel, 0, 2.74, -4.08, 0, 0, Math.PI / 2);
      cyl(0.075, 0.075, 8.0, 12, matSteel, 5.0, 2.92, 0, Math.PI / 2);
      cyl(0.05, 0.05, 8.0, 10, matRust, 4.86, 2.76, 0, Math.PI / 2);
      /* 吊链与挂钩 */
      [2.75, 0.1, -2.3].forEach(function (z) {
        cyl(0.012, 0.012, 0.7, 6, matSteel, -0.55, 2.86, z);
        box(0.1, 0.16, 0.04, matSteel, -0.55, 2.5, z);
      });

      /* 冷白应急灯 */
      [[-1.7, 2.3], [1.5, 0.2], [-0.6, -2.5]].forEach(function (p, i) {
        box(1.3, 0.08, 0.26, matDark, p[0], 3.1, p[1]);
        box(1.14, 0.025, 0.16, i === 1 ? matColdGlow : matColdGlow, p[0], 3.05, p[1]);
        cyl(0.02, 0.02, 0.28, 6, matSteel, p[0], 3.24, p[1]);
      });

      const hemi = new T.HemisphereLight(0xa9c0d0, 0x0a0d10, 0.58);
      group.add(hemi);
      const lightA = new T.PointLight(0xd2e4f0, 17, 14, 2);
      lightA.position.set(-1.7, 2.9, 2.3);
      group.add(lightA);
      const lightB = new T.PointLight(0xd2e4f0, 15, 13, 2);
      lightB.position.set(1.5, 2.9, 0.2);
      group.add(lightB);
      const lightC = new T.PointLight(0xc6dce8, 13, 13, 2);
      lightC.position.set(-0.6, 2.9, -2.5);
      group.add(lightC);

      /* ---------- 西墙：内门与观察窗 ---------- */

      box(0.2, 0.14, 1.5, matSteel, -5.16, 2.3, 2.55);
      box(0.2, 2.3, 0.13, matSteel, -5.16, 1.15, 1.84);
      box(0.2, 2.3, 0.13, matSteel, -5.16, 1.15, 3.26);
      box(0.1, 2.16, 1.16, matDoor, -5.15, 1.08, 2.55);
      box(0.04, 0.52, 0.64, matWindow, -5.09, 1.68, 2.55);
      /* 门内重型机械门闩：横闩 + 两个支座 */
      box(0.1, 0.1, 1.0, matSteel, -5.05, 1.04, 2.55);
      box(0.12, 0.2, 0.1, matDark, -5.12, 1.04, 2.08);
      box(0.12, 0.2, 0.1, matDark, -5.12, 1.04, 3.02);
      box(0.16, 0.16, 0.16, matDark, -5.02, 1.04, 2.55);
      box(0.04, 0.14, 0.04, matBrass, -4.96, 1.04, 2.55);
      box(0.06, 0.05, 0.46, matRust, -5.07, 0.3, 2.55);
      box(0.16, 0.16, 0.1, matDark, -5.14, 2.44, 2.55);
      box(0.05, 0.08, 0.06, matRedGlow, -5.06, 2.44, 2.55);
      plane(1.16, 0.18, matSign, -5.18, 2.62, 2.55, 0, Math.PI / 2, 0);
      /* 被破拆的外圈铰链残片 */
      box(0.2, 0.05, 0.26, matRust, -4.86, 0.03, 3.24, 0, 0.4, 0.12);
      box(0.16, 0.04, 0.2, matSteel, -4.68, 0.025, 3.38, 0, -0.3, -0.1);
      cyl(0.02, 0.02, 0.14, 8, matSteel, -4.92, 0.08, 3.1, 0, 0, 0.6);

      /* ---------- 西南角：倒地的陆衡与腰带 ---------- */

      const stain = new T.Mesh(new T.CircleGeometry(0.58, 20), matBlood);
      stain.position.set(-3.68, 0.016, 1.94);
      stain.rotation.x = -Math.PI / 2;
      group.add(stain);
      /* 躯干 */
      box(0.68, 0.24, 0.44, matJacket, -3.62, 0.14, 1.92, 0, 0.22);
      box(0.5, 0.08, 0.34, matCloth, -3.64, 0.27, 1.92, 0, 0.22);
      /* 头与外套领口 */
      const head = new T.Mesh(new T.SphereGeometry(0.135, 14, 12), matSkin);
      head.position.set(-4.04, 0.15, 1.8);
      group.add(head);
      box(0.16, 0.06, 0.2, matTrouser, -3.98, 0.22, 1.84, 0, 0.22);
      /* 手臂 */
      box(0.46, 0.13, 0.15, matJacket, -3.76, 0.09, 2.2, 0, -0.28);
      box(0.42, 0.12, 0.14, matJacket, -3.58, 0.1, 1.62, 0, 0.5);
      /* 双腿与鞋 */
      box(0.72, 0.16, 0.17, matTrouser, -3.07, 0.11, 1.86, 0, 0.1);
      box(0.72, 0.16, 0.17, matTrouser, -3.05, 0.1, 2.04, 0, -0.06);
      box(0.24, 0.16, 0.18, matDark, -2.66, 0.09, 1.84, 0, 0.08);
      box(0.24, 0.16, 0.18, matDark, -2.64, 0.09, 2.05, 0, -0.06);
      /* 腰带、钥匙与 B2 门禁卡 */
      box(0.08, 0.18, 0.42, matDark, -3.3, 0.15, 1.96, 0, 0.14);
      box(0.07, 0.1, 0.05, matBrass, -3.3, 0.24, 1.78);
      cyl(0.012, 0.012, 0.16, 6, matBrass, -3.26, 0.22, 2.14);
      box(0.02, 0.11, 0.08, matWhite, -3.28, 0.24, 2.17, 0, 0.4);
      /* 散落杂物 */
      box(0.2, 0.04, 0.28, matPaper, -2.3, 0.02, 2.1, 0, 0.4);
      box(0.14, 0.05, 0.18, matDark, -4.4, 0.025, 1.35, 0, -0.3);
      box(0.16, 0.05, 0.12, matCloth, -2.2, 0.025, 1.62, 0, 0.2);

      /* ---------- 东侧：配给箱堆 ---------- */

      box(0.78, 0.62, 0.72, matCrate, 3.0, 0.31, 1.15, 0, 0.04);
      box(0.78, 0.62, 0.72, matCratePlain, 3.84, 0.31, 1.28, 0, -0.05);
      box(0.78, 0.62, 0.72, matCrate, 3.36, 0.93, 1.12, 0, 0.09);
      box(0.78, 0.62, 0.72, matCratePlain, 4.28, 0.31, 0.92, 0, 0.12);
      /* 空位与拆开的纸箱 */
      box(0.66, 0.3, 0.6, matCratePlain, 4.22, 0.78, 1.46, 0, -0.1);
      box(0.3, 0.22, 0.26, matPaper, 3.36, 1.35, 1.1, 0.1, 0.2);
      box(0.12, 0.32, 0.18, matRust, 2.98, 0.78, 1.1, 0, 0.3);
      plane(0.42, 0.22, rackLabelTex('配给 · L1'), 3.38, 0.96, 1.5, 0, 0.09);
      const rationLight = new T.PointLight(0xffcf9a, 2.0, 3.6, 2);
      rationLight.position.set(3.4, 1.7, 2.0);
      group.add(rationLight);

      /* ---------- 东墙：空了一半的货架与氧气罐 ---------- */

      /* 货架框架 */
      [-3.74, -2.32, -0.88].forEach(function (z) {
        box(0.08, 2.78, 0.08, matDark, 4.24, 1.39, z);
        box(0.08, 2.78, 0.08, matDark, 5.12, 1.39, z);
      });
      [0.22, 1.0, 1.78, 2.56].forEach(function (y) {
        box(0.96, 0.06, 3.0, matSteel, 4.68, y, -2.3);
        box(0.06, 0.1, 3.0, matRust, 4.22, y + 0.05, -2.3);
      });
      box(0.06, 2.6, 3.0, matDark, 5.14, 1.4, -2.3);
      /* 中层零散物资 */
      box(0.5, 0.34, 0.58, matPaper, 4.64, 1.2, -3.3, 0, 0.08);
      box(0.46, 0.3, 0.5, matRust, 4.72, 1.18, -0.98, 0, -0.06);
      cyl(0.1, 0.1, 0.28, 12, matAmberGlow, 4.44, 1.17, -1.6);
      cyl(0.1, 0.1, 0.26, 12, matRust, 4.62, 1.16, -1.68);
      box(0.44, 0.3, 0.46, matCratePlain, 4.72, 0.48, -3.2, 0, 0.1);
      /* 上层仅剩的三支氧气罐 */
      [-2.95, -2.5, -2.05].forEach(function (z, i) {
        cyl(0.16, 0.16, 1.02, 16, matTank, 4.66, 3.1, z);
        cyl(0.165, 0.165, 0.18, 16, matTankBand, 4.66, 3.12, z);
        cyl(0.07, 0.07, 0.14, 12, matDark, 4.66, 3.66, z);
        cyl(0.03, 0.03, 0.08, 8, matBrass, 4.66, 3.75, z);
        box(0.05, 0.1, 0.1, i === 1 ? matGreenGlow : matAmberGlow, 4.5, 3.12, z);
      });
      /* 空货位与清单标签 */
      plane(0.44, 0.22, rackLabelTex('O2 · 只剩顶层'), 4.2, 2.32, -1.86, 0, -Math.PI / 2, 0);
      plane(0.38, 0.2, rackLabelTex('配给 · 空'), 4.2, 1.28, -1.36, 0, -Math.PI / 2, 0);
      /* 货架旁纸箱托盘 */
      box(0.94, 0.12, 0.9, matCratePlain, 3.9, 0.06, -0.55, 0, 0.06);
      box(0.52, 0.42, 0.5, matCratePlain, 3.86, 0.33, -0.58, 0, -0.08);

      /* ---------- 北墙：货架墙 ---------- */

      [-1.5, 0.3, 2.1].forEach(function (x) {
        box(0.08, 2.9, 0.08, matDark, x, 1.45, -3.62);
        box(0.08, 2.9, 0.08, matDark, x, 1.45, -4.12);
      });
      [0.26, 1.06, 1.86, 2.66].forEach(function (y) {
        box(3.72, 0.06, 0.62, matSteel, 0.3, y, -3.87);
        box(3.72, 0.1, 0.06, matRust, 0.3, y + 0.05, -3.54);
      });
      box(3.6, 2.5, 0.42, matDark, 0.3, 1.42, -4.06);
      /* 稀疏货物 */
      box(0.54, 0.42, 0.46, matCratePlain, -0.9, 1.32, -3.88, 0, 0.08);
      box(0.44, 0.34, 0.42, matPaper, 1.48, 1.28, -3.88, 0, -0.1);
      box(0.5, 0.38, 0.44, matRust, 0.62, 0.52, -3.86, 0, 0.06);
      box(0.44, 0.32, 0.4, matCratePlain, -1.1, 2.08, -3.9, 0, -0.05);
      cyl(0.1, 0.1, 0.24, 12, matAmberGlow, 1.7, 2.07, -3.88);
      box(0.36, 0.3, 0.34, matPaper, 0.25, 2.05, -3.88, 0, 0.12);
      plane(0.44, 0.2, rackLabelTex('空货位'), 0.3, 1.66, -3.55);

      /* ---------- 西墙：货架 ---------- */

      [-3.16, -1.78, -0.44].forEach(function (z) {
        box(0.08, 2.72, 0.08, matDark, -4.4, 1.36, z);
        box(0.08, 2.72, 0.08, matDark, -5.12, 1.36, z);
      });
      [0.22, 1.0, 1.78, 2.56].forEach(function (y) {
        box(0.82, 0.06, 2.8, matSteel, -4.76, y, -1.8);
        box(0.06, 0.1, 2.8, matRust, -4.34, y + 0.05, -1.8);
      });
      box(0.08, 2.4, 2.76, matDark, -5.15, 1.36, -1.8);
      box(0.54, 0.4, 0.5, matCratePlain, -4.76, 0.46, -2.88, 0, 0.08);
      box(0.48, 0.34, 0.44, matRust, -4.72, 1.22, -0.72, 0, -0.06);
      box(0.42, 0.32, 0.38, matPaper, -4.78, 2.0, -2.4, 0, 0.1);
      cyl(0.1, 0.1, 0.26, 12, matAmberGlow, -4.7, 2.02, -1.2);

      /* ---------- 西北角：维修盖板与备件箱 ---------- */

      /* 地板检修盖板 */
      box(1.08, 0.045, 0.9, matHatch, -2.55, 0.028, -2.65);
      box(0.06, 0.06, 0.24, matDark, -3.06, 0.04, -2.65);
      box(0.06, 0.06, 0.24, matDark, -3.06, 0.04, -2.85);
      /* 压住盖板一角的货架底框 */
      box(0.16, 0.62, 0.16, matRust, -2.02, 0.31, -3.0, 0, 0.1, 0.06);
      box(0.52, 0.09, 0.12, matSteel, -2.22, 0.2, -2.98, 0, 0.2, 0.1);
      box(0.2, 0.14, 0.36, matDark, -2.0, 0.2, -3.14, 0, 0.1);
      const hatchLight = new T.PointLight(0xffc07a, 1.6, 3.0, 2);
      hatchLight.position.set(-2.55, 0.9, -2.1);
      group.add(hatchLight);

      /* 备件箱 */
      box(1.26, 0.9, 0.68, matCrateLabel, -3.7, 0.45, -3.78);
      box(0.68, 0.06, 0.62, matCratePlain, -3.96, 0.93, -3.7, 0, 0, 0.28);
      /* 箱内管件、保险丝与阀轮手柄 */
      cyl(0.055, 0.055, 0.62, 12, matSteel, -4.06, 0.98, -3.78, 0, 0, Math.PI / 2);
      cyl(0.045, 0.045, 0.5, 10, matRust, -3.94, 0.98, -3.9, 0, 0.2, Math.PI / 2);
      box(0.16, 0.12, 0.12, matDark, -4.14, 1.02, -3.62);
      box(0.12, 0.1, 0.1, matPaper, -4.16, 1.03, -3.58, 0, 0.3);
      box(0.18, 0.08, 0.12, matRust, -3.12, 0.98, -3.86);
      /* 红色阀轮手柄 */
      const handleRing = new T.Mesh(new T.TorusGeometry(0.17, 0.03, 8, 20), matRedGlow);
      handleRing.position.set(-3.48, 1.06, -3.62);
      handleRing.rotation.x = -Math.PI / 2 + 0.22;
      group.add(handleRing);
      box(0.26, 0.03, 0.03, matSteel, -3.48, 1.06, -3.62, 0, 0.4, 0);
      box(0.03, 0.03, 0.26, matSteel, -3.48, 1.06, -3.62, 0, 0.4, 0);
      cyl(0.045, 0.045, 0.1, 12, matSteel, -3.48, 1.04, -3.62);
      const partsLight = new T.PointLight(0xffb37a, 2.2, 3.4, 2);
      partsLight.position.set(-3.5, 1.5, -2.8);
      group.add(partsLight);

      /* ---------- 南墙：入口与登记桌 ---------- */

      box(1.4, 0.12, 0.14, matSteel, 0, 2.24, 4.16);
      box(0.12, 2.24, 0.14, matSteel, -0.7, 1.12, 4.16);
      box(0.12, 2.24, 0.14, matSteel, 0.7, 1.12, 4.16);
      box(1.18, 2.12, 0.08, matDoor, 0, 1.06, 4.16, 0, Math.PI);
      box(0.24, 0.06, 0.04, matAmberGlow, 0, 2.38, 4.1);
      plane(1.0, 0.18, matExitSign, 0, 2.56, 4.08, 0, Math.PI);
      box(1.06, 0.03, 0.1, matHazard, 0, 0.015, 4.02);
      /* 门旁登记桌与夹板 */
      box(1.15, 0.06, 0.55, matSteel, 2.1, 0.84, 3.72);
      box(1.0, 0.76, 0.45, matDark, 2.1, 0.42, 3.74);
      box(0.28, 0.03, 0.36, matPaper, 1.82, 0.885, 3.66, 0, 0.2);
      box(0.02, 0.02, 0.1, matDark, 1.82, 0.91, 3.58);
      cyl(0.035, 0.035, 0.12, 10, matSteel, 2.38, 0.93, 3.68);
      box(0.16, 0.2, 0.04, matPaper, 2.7, 0.96, 3.9, 0, -0.2);
      /* 西南角叠放托盘 */
      box(1.0, 0.12, 0.9, matCratePlain, -4.35, 0.06, 3.52, 0, 0.06);
      box(0.94, 0.12, 0.84, matCratePlain, -4.38, 0.18, 3.54, 0, -0.04);
      box(0.6, 0.4, 0.52, matRust, -4.42, 0.44, 3.52, 0, 0.1);
      /* 东南角小推车 */
      box(0.7, 0.06, 0.48, matSteel, 4.62, 0.78, 3.32);
      [[4.32, 3.12], [4.92, 3.12], [4.32, 3.52], [4.92, 3.52]].forEach(function (p) {
        cyl(0.025, 0.025, 0.74, 8, matSteel, p[0], 0.39, p[1]);
      });
      cyl(0.09, 0.09, 0.05, 14, matDark, 4.32, 0.08, 3.14, 0, 0, Math.PI / 2);
      cyl(0.09, 0.09, 0.05, 14, matDark, 4.9, 0.08, 3.14, 0, 0, Math.PI / 2);
      box(0.46, 0.32, 0.36, matPaper, 4.6, 0.97, 3.32, 0, 0.1);
      const doorLight = new T.PointLight(0xbfd6e4, 4.5, 6, 2);
      doorLight.position.set(0, 2.5, 3.72);
      group.add(doorLight);

      /* ---------- 高处警示与角落设备 ---------- */

      box(0.32, 0.5, 0.22, matDark, 5.02, 2.6, 2.2);
      for (let i = 0; i < 3; i++) {
        box(0.04, 0.04, 0.04, i === 1 ? matRedGlow : matAmberGlow, 4.87, 2.72 - i * 0.1, 2.2);
      }
      cyl(0.07, 0.07, 0.5, 10, matSteel, 5.08, 2.1, 1.72, Math.PI / 2);
      box(0.14, 0.2, 0.08, matDark, 5.16, 2.4, -0.1);
      box(0.05, 0.05, 0.04, matRedGlow, 5.11, 2.42, -0.1);
      const redLight = new T.PointLight(0xff4f38, 2.2, 4.0, 2);
      redLight.position.set(4.8, 2.45, 0.15);
      group.add(redLight);
      /* 角落积水/油渍 */
      const puddle = new T.Mesh(new T.CircleGeometry(0.5, 18), new T.MeshStandardMaterial({ color: 0x141c1e, roughness: 0.2, metalness: 0.5, transparent: true, opacity: 0.5 }));
      puddle.position.set(2.6, 0.014, -2.9);
      puddle.rotation.x = -Math.PI / 2;
      group.add(puddle);

      return group;
    }
  });
})(window);
