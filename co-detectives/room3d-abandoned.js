/* 合议侦探 · 废弃区 B2 3D 场景定义 */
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
    id: 'abandoned',
    bounds: { minX: -6.0, maxX: 6.0, minZ: -5.0, maxZ: 4.5, height: 3.4 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 3.8, yaw: 0, pitch: -3 },
    fog: { color: 0x061112, density: 0.02 },
    colliders: [
      { minX: -5.3, maxX: 3.8, minZ: -5.0, maxZ: -3.85 },
      { minX: 3.85, maxX: 5.0, minZ: -5.0, maxZ: -4.35 },
      { minX: 5.55, maxX: 6.0, minZ: -4.15, maxZ: -2.75 },
      { minX: 5.35, maxX: 6.0, minZ: -1.5, maxZ: 0.45 },
      { minX: 4.1, maxX: 5.7, minZ: 1.1, maxZ: 3.1 },
      { minX: -6.0, maxX: -5.2, minZ: -1.0, maxZ: 1.6 },
      { minX: 5.35, maxX: 5.9, minZ: 3.05, maxZ: 3.6 },
      { minX: 2.75, maxX: 3.7, minZ: 3.72, maxZ: 4.3 }
    ],
    anchors: {
      'abandoned-cryo': { x: -0.4, y: 1.6, z: -3.78 },
      'abandoned-dorm': { x: 4.08, y: 1.18, z: 2.1 },
      'abandoned-exit': { x: -3.0, y: 1.45, z: 4.38 },
      'abandoned-shaft': { x: 5.42, y: 1.42, z: -3.4 },
      'abandoned-toolbag': { x: 4.78, y: 1.0, z: -2.35 },
      'abandoned-valve': { x: 5.32, y: 1.4, z: -0.55 }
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
        const r = rng(307);
        g.fillStyle = '#343d3d';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(200,230,224,' + (r() * 0.045).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.15).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
        }
        for (let i = 0; i < 6; i++) {
          const x = r() * w;
          const y = r() * h;
          const rad = 22 + r() * 50;
          const gr = g.createRadialGradient(x, y, 2, x, y, rad);
          gr.addColorStop(0, 'rgba(6,14,13,.42)');
          gr.addColorStop(1, 'rgba(6,14,13,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        g.strokeStyle = 'rgba(6,12,12,.55)';
        g.lineWidth = 1.6;
        for (let i = 0; i < 7; i++) {
          let x = r() * w;
          let y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 5; k++) {
            x += (r() - 0.5) * 42;
            y += (r() - 0.5) * 38;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(0,0,0,.4)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 128); g.lineTo(w, 128);
        g.moveTo(128, 0); g.lineTo(128, h);
        g.stroke();
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(6, 5);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(331);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#2f3b3b');
        gr.addColorStop(0.55, '#273232');
        gr.addColorStop(1, '#172020');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 300; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(190,224,216,.03)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 12, 1 + r() * 3);
        }
        g.strokeStyle = 'rgba(8,14,14,.5)';
        g.lineWidth = 2.5;
        for (let x = 0; x <= w; x += 170) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.beginPath(); g.moveTo(0, 96); g.lineTo(w, 96); g.stroke();
        /* 剥落墙皮 */
        for (let i = 0; i < 4; i++) {
          const x = 20 + r() * (w - 120);
          const y = 110 + r() * 100;
          const pw = 26 + r() * 54;
          const ph = 16 + r() * 34;
          g.fillStyle = 'rgba(96,110,106,.32)';
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + pw, y + r() * 8 - 4);
          g.lineTo(x + pw - r() * 10, y + ph);
          g.lineTo(x + r() * 8, y + ph - r() * 8);
          g.closePath();
          g.fill();
        }
        for (let i = 0; i < 6; i++) {
          const x = 20 + r() * (w - 60);
          const len = 30 + r() * 80;
          const g2 = g.createLinearGradient(0, 0, 0, len);
          g2.addColorStop(0, 'rgba(10,20,18,.32)');
          g2.addColorStop(1, 'rgba(10,20,18,0)');
          g.fillStyle = g2;
          g.fillRect(x, 0, 2 + r() * 5, len);
        }
      });

      const screenTex = canvasTex(512, 360, function (g, w, h) {
        g.fillStyle = '#06110f';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1e5a4c';
        g.lineWidth = 10;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = 'rgba(65,224,164,.12)';
        g.fillRect(24, 24, w - 48, 64);
        g.fillStyle = '#5ff0b8';
        g.font = 'bold 38px sans-serif';
        g.fillText('零号计划', 40, 68);
        g.fillStyle = '#3eb894';
        g.font = 'bold 18px monospace';
        g.fillText('ZERO PROJECT', 250, 64);
        g.fillStyle = '#1b3f36';
        g.fillRect(24, 104, w - 48, 156);
        for (let i = 0; i < 12; i++) {
          const col = i % 6;
          const row = Math.floor(i / 6);
          g.fillStyle = '#2c6a58';
          g.fillRect(38 + col * 74, 118 + row * 66, 54, 48);
          g.fillStyle = '#66f2bc';
          g.fillRect(62 + col * 74, 130 + row * 66, 6, 24);
          g.fillStyle = '#6f9389';
          g.font = '12px monospace';
          g.fillText('POD ' + (i + 1 < 10 ? '0' : '') + (i + 1), 44 + col * 74, 160 + row * 66);
        }
        g.fillStyle = '#58e8b2';
        g.font = 'bold 20px monospace';
        g.fillText('休眠中  12/12', 34, 296);
        g.fillStyle = '#cfa64a';
        g.font = 'bold 18px monospace';
        g.fillText('O2 PRIORITY / LOCK', 278, 296);
        g.fillStyle = 'rgba(92,232,182,.65)';
        g.font = '14px monospace';
        g.fillText('CTRL-02  LINK OK', 34, 330);
        g.fillStyle = 'rgba(0,0,0,.18)';
        for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
      });

      const carveTex = canvasTex(640, 384, function (g, w, h) {
        g.fillStyle = '#2c3837';
        g.fillRect(0, 0, w, h);
        const r = rng(349);
        for (let i = 0; i < 200; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(190,220,214,.03)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        g.save();
        g.translate(w / 2, h / 2);
        g.rotate(-0.05);
        g.fillStyle = 'rgba(208,224,216,.5)';
        g.font = 'bold 88px sans-serif';
        g.textAlign = 'center';
        g.fillText('阿宁', 0, -18);
        g.font = 'bold 68px sans-serif';
        g.fillText('等春天', 0, 82);
        g.restore();
        g.strokeStyle = 'rgba(224,236,228,.28)';
        g.lineWidth = 2;
        for (let i = 0; i < 18; i++) {
          const x = 120 + r() * 400;
          const y = 90 + r() * 210;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + r() * 30 - 15, y + r() * 26 - 13);
          g.stroke();
        }
        g.fillStyle = 'rgba(8,14,14,.32)';
        g.fillRect(0, h - 40, w, 40);
      });

      const exitSignTex = canvasTex(640, 112, function (g, w, h) {
        g.fillStyle = '#0f1c19';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#3f7a69';
        g.lineWidth = 4;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#d6efe5';
        g.font = 'bold 38px sans-serif';
        g.fillText('应急梯 · 直通 L1', 26, 68);
        g.fillStyle = '#63e6b8';
        g.font = 'bold 22px monospace';
        g.fillText('PUSH', 508, 64);
      });

      const b2SignTex = canvasTex(768, 128, function (g, w, h) {
        g.fillStyle = '#111d1c';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#4d6f68';
        g.lineWidth = 5;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#d2e2dc';
        g.font = 'bold 48px sans-serif';
        g.fillText('B2 · 废弃区', 30, 80);
        g.fillStyle = '#78988f';
        g.font = 'bold 24px monospace';
        g.fillText('SEALED LEVEL', 408, 74);
        g.fillStyle = '#c69a36';
        g.font = 'bold 18px monospace';
        g.fillText('封存层', 660, 48);
      });

      const valveLabelTex = canvasTex(384, 96, function (g, w, h) {
        g.fillStyle = '#2a2417';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c99b36';
        g.fillRect(0, 0, w, 26);
        g.fillStyle = '#1b1710';
        g.font = 'bold 16px sans-serif';
        g.fillText('注意 · 手动旁路', 16, 19);
        g.fillStyle = '#ecd8a4';
        g.font = 'bold 30px sans-serif';
        g.fillText('通风总阀', 24, 62);
        g.fillStyle = '#b9a576';
        g.font = '14px monospace';
        g.fillText('MAIN VENT', 212, 58);
      });

      const shaftLabelTex = canvasTex(320, 80, function (g, w, h) {
        g.fillStyle = '#1b2323';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#71908a';
        g.lineWidth = 4;
        g.strokeRect(3, 3, w - 6, h - 6);
        g.fillStyle = '#cfe2dc';
        g.font = 'bold 32px sans-serif';
        g.fillText('检修竖井', 22, 50);
        g.fillStyle = '#c69a36';
        g.font = '16px monospace';
        g.fillText('B2', 252, 48);
      });

      const gaugeTex = canvasTex(128, 128, function (g, w, h) {
        g.fillStyle = '#0d1615';
        g.beginPath();
        g.arc(64, 64, 62, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#6f8a84';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(64, 64, 54, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = 'rgba(180,220,208,.65)';
        g.lineWidth = 2;
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * 0.8 + i * Math.PI * 0.15;
          g.beginPath();
          g.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
          g.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
          g.stroke();
        }
        g.strokeStyle = '#ff6a4a';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(64, 64);
        g.lineTo(96, 40);
        g.stroke();
        g.fillStyle = '#cfe2dc';
        g.beginPath();
        g.arc(64, 64, 5, 0, Math.PI * 2);
        g.fill();
      });

      const timerTex = canvasTex(192, 160, function (g, w, h) {
        g.fillStyle = '#202a29';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#5d726c';
        g.lineWidth = 6;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#0b1211';
        g.fillRect(20, 20, w - 40, 64);
        g.fillStyle = '#ffb04e';
        g.font = 'bold 34px monospace';
        g.fillText('03:00', 32, 64);
        g.fillStyle = '#b4553c';
        g.fillRect(20, 100, 104, 34);
        g.fillStyle = '#e5d5b5';
        g.font = 'bold 18px sans-serif';
        g.fillText('定时', 56, 124);
        g.fillStyle = '#63e6b8';
        g.beginPath();
        g.arc(160, 118, 7, 0, Math.PI * 2);
        g.fill();
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.18 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0.12 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x131c1c, roughness: 0.95, metalness: 0.1 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x566568, roughness: 0.58, metalness: 0.6 });
      const matDark = new T.MeshStandardMaterial({ color: 0x1d2627, roughness: 0.76, metalness: 0.4 });
      const matRust = new T.MeshStandardMaterial({ color: 0x654330, roughness: 0.9, metalness: 0.28 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.44, metalness: 0.8 });
      const matConcrete = new T.MeshStandardMaterial({ color: 0x3a4443, roughness: 0.95, metalness: 0.05 });
      const matInsulation = new T.MeshStandardMaterial({ color: 0xa9b6b6, roughness: 0.62, metalness: 0.35 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x475651, roughness: 0.96, metalness: 0.02 });
      const matSheet = new T.MeshStandardMaterial({ color: 0x8c9a90, roughness: 0.94, metalness: 0.02 });
      const matBlanket = new T.MeshStandardMaterial({ color: 0x5a4c58, roughness: 0.96, metalness: 0.02 });
      const matPillow = new T.MeshStandardMaterial({ color: 0x9c9f8d, roughness: 0.96, metalness: 0.02 });
      const matWood = new T.MeshStandardMaterial({ color: 0x66503a, roughness: 0.88, metalness: 0.05 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xc9c2a8, roughness: 0.92, metalness: 0.02 });
      const matWire = new T.MeshStandardMaterial({ color: 0x9a3327, roughness: 0.7, metalness: 0.15 });
      const matWireB = new T.MeshStandardMaterial({ color: 0x2f5f8a, roughness: 0.7, metalness: 0.15 });
      const matPodGlass = new T.MeshStandardMaterial({ color: 0x4f9a8c, roughness: 0.16, metalness: 0.35, transparent: true, opacity: 0.38, depthWrite: false });
      const matPodCore = new T.MeshBasicMaterial({ color: 0x36d69a, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
      const matPodCap = new T.MeshStandardMaterial({ color: 0x2c3a3a, roughness: 0.5, metalness: 0.62 });
      const matScreen = new T.MeshBasicMaterial({ map: screenTex, toneMapped: false });
      const matCarve = new T.MeshStandardMaterial({ map: carveTex, roughness: 0.94, metalness: 0.05 });
      const matExitSign = new T.MeshBasicMaterial({ map: exitSignTex, toneMapped: false });
      const matB2Sign = new T.MeshBasicMaterial({ map: b2SignTex, toneMapped: false });
      const matValveLabel = new T.MeshBasicMaterial({ map: valveLabelTex, toneMapped: false });
      const matShaftLabel = new T.MeshBasicMaterial({ map: shaftLabelTex, toneMapped: false });
      const matGauge = new T.MeshBasicMaterial({ map: gaugeTex, toneMapped: false });
      const matTimer = new T.MeshBasicMaterial({ map: timerTex, toneMapped: false });
      const matCyanGlow = new T.MeshBasicMaterial({ color: 0x7cf0e2, toneMapped: false });
      const matGreenGlow = new T.MeshBasicMaterial({ color: 0x63e6b0, toneMapped: false });
      const matRedGlow = new T.MeshBasicMaterial({ color: 0xff5a46, toneMapped: false });
      const matAmberGlow = new T.MeshBasicMaterial({ color: 0xffb45c, toneMapped: false });
      const matShaftDark = new T.MeshBasicMaterial({ color: 0x04090a });

      /* ---------- 房间外壳 ---------- */

      plane(12, 9.5, matFloor, 0, 0, -0.25, -Math.PI / 2);
      plane(12, 9.5, matCeil, 0, 3.4, -0.25, Math.PI / 2);
      box(12.16, 3.4, 0.16, matWall, 0, 1.7, -5.08);
      box(12.16, 3.4, 0.16, matWall, 0, 1.7, 4.58);
      box(0.16, 3.4, 9.72, matWall, -6.08, 1.7, -0.25);
      box(0.16, 3.4, 9.72, matWall, 6.08, 1.7, -0.25);

      box(11.8, 0.12, 0.06, matDark, 0, 0.1, -4.98);
      box(11.8, 0.12, 0.06, matDark, 0, 0.1, 4.48);
      box(0.06, 0.12, 9.3, matDark, -5.98, 0.1, -0.25);
      box(0.06, 0.12, 9.3, matDark, 5.98, 0.1, -0.25);

      /* 顶部横梁与破损管线 */
      [-3.6, -1.4, 0.8, 3.0].forEach(function (z) {
        box(12, 0.16, 0.22, matDark, 0, 3.22, z);
      });
      cyl(0.11, 0.11, 10.6, 12, matRust, 0, 2.98, -4.72, 0, 0, Math.PI / 2);
      cyl(0.07, 0.07, 10.2, 10, matSteel, 0, 2.84, -4.8, 0, 0, Math.PI / 2);
      cyl(0.075, 0.075, 6.0, 12, matSteel, -5.82, 2.86, 0.6, Math.PI / 2);
      cyl(0.05, 0.05, 6.0, 10, matRust, -5.72, 2.7, 0.6, Math.PI / 2);
      cyl(0.06, 0.06, 6.0, 10, matSteel, 5.82, 2.86, 0.25, Math.PI / 2);
      cyl(0.035, 0.035, 3.2, 8, matWire, -3.2, 2.7, -2.2, 0.2, 0, Math.PI / 2);
      cyl(0.03, 0.03, 2.4, 8, matWireB, -1.2, 2.66, 0.4, 0.15, 0.2, Math.PI / 2);

      /* 应急灯与灯光 */
      [[-2.2, -1.0], [1.8, -3.0], [0.8, 2.4]].forEach(function (p, i) {
        box(1.2, 0.08, 0.26, matDark, p[0], 3.08, p[1]);
        box(1.04, 0.03, 0.16, matCyanGlow, p[0], 3.03, p[1]);
        cyl(0.02, 0.02, 0.24, 6, matSteel, p[0], 3.22, p[1]);
      });
      const hemi = new T.HemisphereLight(0x7fd0c8, 0x040a0c, 0.5);
      group.add(hemi);
      const lightA = new T.PointLight(0x7ce4dc, 14, 15, 2);
      lightA.position.set(-2.2, 2.88, -1.0);
      group.add(lightA);
      const lightB = new T.PointLight(0x7ce4dc, 13, 14, 2);
      lightB.position.set(1.8, 2.88, -3.0);
      group.add(lightB);
      const lightC = new T.PointLight(0x86dad2, 10, 12, 2);
      lightC.position.set(0.8, 2.88, 2.4);
      group.add(lightC);
      const podLight = new T.PointLight(0x4fe6a4, 5.5, 9, 2);
      podLight.position.set(-0.4, 1.9, -3.4);
      group.add(podLight);

      /* ---------- 北墙：十二个低温休眠舱 ---------- */

      /* 舱体顶梁与管线 */
      box(9.6, 0.22, 0.5, matDark, -0.4, 2.72, -4.35);
      cyl(0.07, 0.07, 9.4, 12, matSteel, -0.4, 2.9, -4.55, 0, 0, Math.PI / 2);
      cyl(0.05, 0.05, 9.4, 10, matInsulation, -0.4, 3.0, -4.62, 0, 0, Math.PI / 2);
      for (let i = 0; i < 12; i++) {
        const x = -4.6 + i * 0.7;
        const z = -4.45;
        cyl(0.27, 0.29, 0.18, 16, matDark, x, 0.09, z);
        cyl(0.24, 0.26, 0.12, 16, matSteel, x, 0.22, z);
        cyl(0.125, 0.125, 1.5, 12, matPodCore, x, 1.1, z).renderOrder = 1;
        cyl(0.235, 0.235, 1.82, 16, matPodGlass, x, 1.16, z).renderOrder = 2;
        cyl(0.255, 0.255, 0.14, 16, matPodCap, x, 2.12, z);
        cyl(0.26, 0.26, 0.06, 16, matSteel, x, 2.02, z);
        /* 舱体正面指示灯与面板 */
        box(0.16, 0.24, 0.06, matDark, x, 0.36, z + 0.26);
        box(0.1, 0.05, 0.04, matGreenGlow, x, 0.4, z + 0.29);
        box(0.035, 0.035, 0.04, i % 4 === 3 ? matAmberGlow : matGreenGlow, x + 0.11, 0.28, z + 0.26);
        cyl(0.04, 0.04, 0.28, 8, matSteel, x, 2.34, z, 0, 0, 0);
        box(0.06, 0.06, 0.22, matRust, x, 2.46, z + 0.1, 0.4);
      }
      /* 休眠舱前地面护栏基座线 */
      box(9.4, 0.03, 0.08, matDark, -0.4, 0.015, -3.82);

      /* 零号计划控制台（北墙东侧） */
      box(1.3, 0.92, 0.62, matDark, 4.4, 0.46, -4.62);
      box(1.36, 0.07, 0.68, matSteel, 4.4, 0.95, -4.62);
      box(1.24, 0.86, 0.08, matDark, 4.4, 1.66, -4.96);
      plane(1.12, 0.76, matScreen, 4.4, 1.66, -4.9);
      box(0.32, 0.2, 0.16, matDark, 4.2, 1.16, -4.54);
      for (let i = 0; i < 4; i++) {
        box(0.08, 0.04, 0.05, i === 0 ? matRedGlow : matGreenGlow, 3.98 + i * 0.26, 1.02, -4.42);
      }
      const screenLight = new T.PointLight(0x58e8b4, 2.6, 4.0, 2);
      screenLight.position.set(4.3, 1.7, -4.4);
      group.add(screenLight);

      /* ---------- 东墙北段：检修竖井、保温棉与靴印 ---------- */

      /* 竖井开口 */
      plane(1.02, 2.24, matShaftDark, 5.985, 1.32, -3.4, 0, -Math.PI / 2, 0);
      box(0.16, 2.56, 0.14, matSteel, 5.85, 1.28, -3.98);
      box(0.16, 2.56, 0.14, matSteel, 5.85, 1.28, -2.82);
      box(0.18, 0.14, 1.3, matSteel, 5.85, 2.5, -3.4);
      box(0.18, 0.12, 1.3, matRust, 5.85, 0.16, -3.4);
      plane(0.82, 0.2, matShaftLabel, 5.74, 2.24, -3.4, 0, -Math.PI / 2, 0);
      /* 井内爬梯 */
      box(0.05, 2.1, 0.05, matRust, 5.9, 1.2, -3.66);
      box(0.05, 2.1, 0.05, matRust, 5.9, 1.2, -3.14);
      for (let i = 0; i < 6; i++) {
        box(0.04, 0.04, 0.56, matSteel, 5.9, 0.32 + i * 0.34, -3.4);
      }
      /* 撕开的银色保温棉与碎屑 */
      box(0.06, 0.62, 0.24, matInsulation, 5.62, 2.0, -2.78, 0.15, 0, 0.3);
      box(0.08, 0.4, 0.2, matInsulation, 5.68, 0.45, -3.84, 0, 0.4, 0.25);
      box(0.2, 0.03, 0.12, matInsulation, 4.92, 0.018, -3.24, 0, 0.5, 0);
      box(0.16, 0.025, 0.1, matInsulation, 4.62, 0.016, -2.94, 0, -0.3, 0);
      /* 地面 43 码防滑靴印（简化鞋底轮廓） */
      [[5.02, -3.06, 0.42], [4.78, -2.86, 0.35]].forEach(function (p) {
        box(0.14, 0.012, 0.34, matDark, p[0], 0.012, p[1], 0, p[2], 0);
        box(0.11, 0.012, 0.12, matDark, p[0] + Math.sin(p[2]) * 0.2, 0.013, p[1] - Math.cos(p[2]) * 0.2, 0, p[2], 0);
      });

      /* ---------- 竖井旁：工具袋与重型管钳 ---------- */

      box(0.52, 0.2, 0.36, matCloth, 4.78, 0.1, -2.35, 0, 0.25);
      box(0.46, 0.06, 0.3, matCloth, 4.78, 0.23, -2.35, 0, 0.25, 0.06);
      cyl(0.03, 0.03, 0.44, 10, matSteel, 4.68, 0.4, -2.32, 0.12, 0, 0.18);
      box(0.14, 0.09, 0.1, matSteel, 4.58, 0.62, -2.33, 0, 0, 0.2);
      box(0.1, 0.07, 0.08, matSteel, 4.68, 0.66, -2.33, 0, 0.2, -0.2);
      for (let i = 0; i < 4; i++) {
        box(0.06, 0.05, 0.055, matDark, 4.7 + i * 0.05 * 0.35, 0.38 + i * 0.055, -2.32, 0, 0, 0.18);
      }
      box(0.14, 0.03, 0.22, matRust, 4.54, 0.018, -2.12, 0, 0.6, 0);

      /* ---------- 东墙中段：通风总阀与定时旁路 ---------- */

      /* 竖向主管与横向管路 */
      cyl(0.11, 0.11, 2.6, 14, matSteel, 5.84, 1.3, -0.55);
      cyl(0.13, 0.13, 0.12, 14, matRust, 5.84, 0.5, -0.55);
      cyl(0.13, 0.13, 0.12, 14, matRust, 5.84, 2.1, -0.55);
      cyl(0.1, 0.1, 2.2, 14, matSteel, 5.84, 2.55, -0.55, Math.PI / 2, 0, 0);
      cyl(0.07, 0.07, 2.9, 10, matRust, 5.7, 2.76, -0.55, Math.PI / 2, 0, 0);
      cyl(0.075, 0.075, 1.0, 10, matSteel, 5.78, 2.86, -0.55, 0, 0, Math.PI / 2);
      /* 阀体 */
      cyl(0.23, 0.23, 0.34, 18, matRust, 5.78, 1.34, -0.55, 0, 0, Math.PI / 2);
      cyl(0.26, 0.26, 0.06, 18, matDark, 5.62, 1.34, -0.55, 0, 0, Math.PI / 2);
      /* 被拆走手柄的阀杆 */
      cyl(0.045, 0.045, 0.24, 12, matSteel, 5.46, 1.34, -0.55, 0, 0, Math.PI / 2);
      box(0.1, 0.07, 0.07, matSteel, 5.35, 1.34, -0.55);
      /* 压力表 */
      plane(0.28, 0.28, matGauge, 5.66, 1.92, -0.18, 0, -Math.PI / 2, 0);
      cyl(0.16, 0.16, 0.05, 18, matDark, 5.69, 1.92, -0.18, 0, 0, Math.PI / 2);
      /* 机械定时器与彩色拉索 */
      box(0.22, 0.34, 0.3, matDark, 5.72, 1.78, -1.05);
      plane(0.26, 0.22, matTimer, 5.6, 1.82, -1.05, 0, -Math.PI / 2, 0);
      box(0.03, 0.5, 0.03, matWire, 5.5, 1.95, -0.92, 0.2, 0, 0.25);
      box(0.03, 0.42, 0.03, matWireB, 5.52, 1.82, -1.22, -0.15, 0, 0.2);
      cyl(0.02, 0.02, 0.62, 6, matDark, 5.46, 2.2, -0.78, 0.4, 0, 0.15);
      box(0.08, 0.08, 0.08, matAmberGlow, 5.56, 1.58, -1.05);
      plane(0.86, 0.22, matValveLabel, 5.96, 2.2, -0.55, 0, -Math.PI / 2, 0);
      /* 地面的警示条与管钳接口 */
      box(0.14, 0.012, 2.0, matSteel, 5.22, 0.012, -0.55, 0, 0, 0);
      const valveLight = new T.PointLight(0xffb25e, 2.0, 3.4, 2);
      valveLight.position.set(5.1, 1.5, -0.55);
      group.add(valveLight);

      /* ---------- 东南角：旧宿舍床铺与墙上刻字 ---------- */

      const bedZ0 = 1.14;
      const bedZ1 = 3.06;
      const bedX0 = 4.42;
      const bedX1 = 5.28;
      const bedCZ = (bedZ0 + bedZ1) / 2;
      const bedCX = (bedX0 + bedX1) / 2;
      [bedX0, bedX1].forEach(function (x) {
        box(0.05, 1.05, 0.05, matSteel, x, 0.52, bedZ0);
        box(0.05, 0.7, 0.05, matSteel, x, 0.35, bedZ1);
        box(0.05, 0.08, bedZ1 - bedZ0, matSteel, x, 0.4, bedCZ);
      });
      box(bedX1 - bedX0, 0.06, 0.05, matSteel, bedCX, 0.42, bedZ0);
      box(bedX1 - bedX0, 0.06, 0.05, matSteel, bedCX, 0.42, bedZ1);
      box(bedX1 - bedX0, 0.05, 0.05, matSteel, bedCX, 0.92, bedZ0);
      box(0.04, 0.42, 0.04, matSteel, bedCX, 0.74, bedZ0);
      box(0.05, 0.52, 0.05, matSteel, bedX0, 0.7, bedZ0);
      box(0.05, 0.52, 0.05, matSteel, bedX1, 0.7, bedZ0);
      /* 床板与旧床垫 */
      box(0.82, 0.06, 1.86, matWood, bedCX, 0.48, bedCZ);
      box(0.76, 0.12, 1.78, matSheet, bedCX, 0.57, bedCZ);
      box(0.72, 0.05, 1.1, matBlanket, bedCX, 0.66, bedCZ + 0.32, 0.02, 0.04, 0.03);
      box(0.56, 0.09, 0.36, matPillow, bedCX, 0.66, bedZ0 + 0.28);
      /* 床下单只女式工作靴与散落物 */
      box(0.16, 0.34, 0.24, matDark, 4.62, 0.17, 2.42, 0, 0.12);
      box(0.15, 0.34, 0.23, matRust, 4.62, 0.17, 2.68, 0, -0.08);
      box(0.2, 0.28, 0.26, matCloth, 5.02, 0.14, 2.74, 0, 0.2);
      /* 墙上刻字 */
      plane(1.5, 0.94, matCarve, 5.985, 1.62, 2.1, 0, -Math.PI / 2, 0);
      /* 床边旧柜 */
      box(0.42, 0.72, 0.5, matWood, 5.6, 0.36, 3.32);
      box(0.44, 0.05, 0.54, matDark, 5.6, 0.73, 3.32);
      cyl(0.03, 0.03, 0.12, 8, matBrass, 5.38, 0.4, 3.32, 0, 0, Math.PI / 2);
      box(0.18, 0.24, 0.03, matPaper, 5.72, 0.9, 3.3, 0, 0.6);
      const dormLight = new T.PointLight(0xffd6a0, 2.2, 4.0, 2);
      dormLight.position.set(3.6, 1.5, 2.2);
      group.add(dormLight);

      /* ---------- 南墙：应急梯门内侧与 B2 标识 ---------- */

      box(1.42, 0.12, 0.14, matSteel, -3.0, 2.24, 4.44);
      box(0.12, 2.24, 0.14, matSteel, -3.68, 1.12, 4.44);
      box(0.12, 2.24, 0.14, matSteel, -2.32, 1.12, 4.44);
      box(1.16, 2.14, 0.08, matSteel, -3.0, 1.07, 4.43);
      /* 内侧推杆 */
      box(0.9, 0.08, 0.08, matRust, -3.0, 1.1, 4.36);
      box(0.1, 0.16, 0.1, matDark, -3.4, 1.1, 4.38);
      box(0.1, 0.16, 0.1, matDark, -2.6, 1.1, 4.38);
      box(0.94, 0.18, 0.02, matInsulation, -3.0, 1.85, 4.38);
      box(0.26, 0.06, 0.04, matGreenGlow, -3.0, 2.38, 4.36);
      plane(1.08, 0.2, matExitSign, -3.0, 2.56, 4.38, 0, Math.PI);
      box(1.1, 0.03, 0.1, matSteel, -3.0, 0.015, 4.28);
      plane(1.8, 0.3, matB2Sign, -3.0, 2.95, 4.44, 0, Math.PI);
      const exitLight = new T.PointLight(0x7de6c8, 3.8, 5.5, 2);
      exitLight.position.set(-3.0, 2.35, 4.0);
      group.add(exitLight);

      /* ---------- 西侧：坍塌杂物与应急照明 ---------- */

      box(0.72, 1.6, 0.88, matDark, -5.32, 0.8, 0.25, 0, 0.08, 0.04);
      box(0.8, 0.06, 0.96, matRust, -5.3, 1.63, 0.25, 0, 0.12, 0.1);
      box(0.5, 0.36, 0.4, matConcrete, -5.15, 0.18, -0.62, 0, 0.2);
      box(0.46, 0.32, 0.38, matConcrete, -5.08, 0.17, 1.12, 0, -0.15);
      box(0.62, 0.42, 0.52, matRust, -4.85, 0.21, 0.42, 0.05, 0.3, 0.12);
      cyl(0.06, 0.06, 1.5, 10, matSteel, -5.6, 1.9, 1.35, 0.3, 0, Math.PI / 2 - 0.2);
      box(0.3, 0.12, 0.36, matInsulation, -4.5, 0.06, -1.45, 0, 0.4, 0.1);
      /* 入口东侧废弃箱与碎砖 */
      box(0.7, 0.62, 0.6, matWood, 3.2, 0.31, 4.02, 0, 0.15);
      box(0.5, 0.3, 0.36, matConcrete, 3.25, 0.75, 4.04, 0, -0.3);
      box(0.24, 0.14, 0.2, matConcrete, 2.2, 0.07, 3.4, 0, 0.5);
      box(0.18, 0.1, 0.16, matConcrete, 2.62, 0.05, 3.72, 0, -0.2);
      /* 地面浅水渍反光 */
      [[-1.8, 0.6, 0.7], [1.6, -1.2, 0.55], [3.4, 1.5, 0.45]].forEach(function (p) {
        const puddle = new T.Mesh(new T.CircleGeometry(p[2], 18), new T.MeshStandardMaterial({ color: 0x0d1a18, roughness: 0.14, metalness: 0.55, transparent: true, opacity: 0.45 }));
        puddle.position.set(p[0], 0.014, p[1]);
        puddle.rotation.x = -Math.PI / 2;
        group.add(puddle);
      });
      /* 角落警示灯 */
      box(0.16, 0.22, 0.08, matDark, -5.9, 2.5, 4.2);
      box(0.07, 0.07, 0.04, matRedGlow, -5.9, 2.5, 4.14);

      return group;
    }
  });
})(window);
