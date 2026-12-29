/* 合议侦探 · 中央控制室 3D 场景定义（原型） */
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
    id: 'control',
    bounds: { minX: -5.2, maxX: 5.2, minZ: -3.8, maxZ: 3.8, height: 3.2 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 2.95, yaw: 0, pitch: -4 },
    fog: { color: 0x07090b, density: 0.018 },
    colliders: [
      { minX: -2.65, maxX: 2.65, minZ: -3.8, maxZ: -2.42 },
      { minX: 3.3, maxX: 5.2, minZ: -2.05, maxZ: -0.95 },
      { minX: 0.35, maxX: 2.1, minZ: 0.05, maxZ: 1.05 },
      { minX: 4.4, maxX: 5.2, minZ: -0.15, maxZ: 1.15 },
      { minX: 4.5, maxX: 5.2, minZ: 1.35, maxZ: 2.35 },
      { minX: -5.2, maxX: -3.6, minZ: 2.3, maxZ: 3.4 }
    ],
    anchors: {
      'control-b2door': { x: -4.96, y: 1.32, z: -0.68 },
      'control-airlock': { x: -3.85, y: 2.16, z: -3.55 },
      'control-console': { x: 0, y: 1.96, z: -2.55 },
      'control-broadcast': { x: 4.72, y: 1.58, z: -1.5 },
      'control-desk': { x: 1.64, y: 0.72, z: 1.02 },
      'control-toolbox': { x: 4.62, y: 1.36, z: 0.5 },
      'control-calendar': { x: 0.62, y: 1.34, z: 0.72 },
      'control-oxygen': { x: 3.15, y: 2.36, z: -3.56 }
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

      /* ---------- 程序化贴图与材质 ---------- */

      const floorTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(11);
        g.fillStyle = '#24292b';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 700; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,' + (r() * 0.05).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.13).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
        }
        for (let i = 0; i < 5; i++) {
          const x = r() * w;
          const y = r() * h;
          const rad = 26 + r() * 46;
          const gr = g.createRadialGradient(x, y, 2, x, y, rad);
          gr.addColorStop(0, 'rgba(6,8,9,.38)');
          gr.addColorStop(1, 'rgba(6,8,9,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        g.strokeStyle = 'rgba(0,0,0,.36)';
        g.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          let x = r() * w;
          let y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 4; k++) {
            x += (r() - 0.5) * 44;
            y += (r() - 0.5) * 44;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(0,0,0,.42)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 128); g.lineTo(w, 128);
        g.moveTo(128, 0); g.lineTo(128, h);
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.045)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, 130); g.lineTo(w, 130);
        g.moveTo(130, 0); g.lineTo(130, h);
        g.stroke();
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(6, 5);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(23);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#333c40');
        gr.addColorStop(0.55, '#2b3337');
        gr.addColorStop(1, '#1b2023');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 300; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.09)';
          g.fillRect(r() * w, r() * h, 2 + r() * 9, 1 + r() * 3);
        }
        g.strokeStyle = 'rgba(0,0,0,.42)';
        g.lineWidth = 2;
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.beginPath(); g.moveTo(0, 176); g.lineTo(w, 176); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.05)';
        g.lineWidth = 1;
        for (let x = 2; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.beginPath(); g.moveTo(0, 178); g.lineTo(w, 178); g.stroke();
        for (let x = 14; x < w; x += 128) {
          for (let y = 14; y < h; y += 62) {
            g.fillStyle = 'rgba(0,0,0,.35)';
            g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,255,255,.08)';
            g.beginPath(); g.arc(x - 0.6, y - 0.6, 1.1, 0, Math.PI * 2); g.fill();
          }
        }
        for (let i = 0; i < 8; i++) {
          const x = 30 + r() * (w - 60);
          const len = 40 + r() * 80;
          const gr2 = g.createLinearGradient(0, 176, 0, 176 + len);
          gr2.addColorStop(0, 'rgba(126,74,42,.42)');
          gr2.addColorStop(1, 'rgba(126,74,42,0)');
          g.fillStyle = gr2;
          g.fillRect(x, 176, 3 + r() * 5, len);
        }
      });

      const hazardTex = canvasTex(128, 32, function (g, w, h) {
        g.fillStyle = '#12100d';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c18f2e';
        for (let x = -32; x < w + 32; x += 32) {
          g.beginPath();
          g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0);
          g.closePath();
          g.fill();
        }
      });
      hazardTex.wrapS = hazardTex.wrapT = T.RepeatWrapping;
      hazardTex.repeat.set(3, 1);

      function screenTexture(seed, title) {
        return canvasTex(512, 320, function (g, w, h) {
          const r = rng(seed);
          const bg = g.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#04171a');
          bg.addColorStop(1, '#020c0d');
          g.fillStyle = bg;
          g.fillRect(0, 0, w, h);
          g.strokeStyle = 'rgba(70,255,200,.07)';
          g.lineWidth = 1;
          for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
          for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
          g.fillStyle = 'rgba(60,240,200,.14)';
          g.fillRect(0, 0, w, 34);
          g.fillStyle = '#58f0c2';
          g.font = 'bold 17px monospace';
          g.fillText(title, 14, 23);
          g.fillStyle = 'rgba(88,240,194,.55)';
          g.font = '11px monospace';
          g.fillText('SYS ONLINE', w - 104, 22);
          g.strokeStyle = 'rgba(120,255,220,.28)';
          g.strokeRect(14, 48, 150, 116);
          g.fillStyle = 'rgba(70,240,190,.5)';
          for (let i = 0; i < 6; i++) {
            g.fillRect(24, 60 + i * 16, 30 + r() * 92, 4);
          }
          g.strokeStyle = '#45f5c0';
          g.lineWidth = 2;
          g.beginPath();
          for (let x = 0; x <= 296; x += 8) {
            const y = 235 + Math.sin(x * 0.035 + seed) * 22 + Math.sin(x * 0.11) * 9 + (r() - 0.5) * 4;
            if (x === 0) g.moveTo(184 + x, y);
            else g.lineTo(184 + x, y);
          }
          g.stroke();
          g.fillStyle = 'rgba(60,220,180,.55)';
          for (let i = 0; i < 12; i++) {
            const bh = 14 + r() * 42;
            g.fillRect(20 + i * 39, 302 - bh, 22, bh);
          }
          g.fillStyle = 'rgba(255,170,60,.82)';
          g.fillRect(14, 286, 6 + r() * 10, 8);
          g.fillStyle = 'rgba(88,240,194,.72)';
          g.font = '11px monospace';
          for (let i = 0; i < 4; i++) {
            g.fillText('CH-0' + (i + 1) + '  ' + (60 + Math.floor(r() * 39)) + '%', 182 + (i % 2) * 154, 62 + Math.floor(i / 2) * 30);
          }
          g.fillStyle = 'rgba(0,0,0,.16)';
          for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
        });
      }

      const terminalTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#031312';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(70,255,200,.35)';
        g.strokeRect(6, 6, w - 12, h - 12);
        g.font = 'bold 16px monospace';
        g.fillStyle = '#52f3c0';
        g.fillText('AIRLOCK LOG', 16, 32);
        g.font = '13px monospace';
        g.fillStyle = 'rgba(82,243,192,.85)';
        const lines = ['22:40 LU HENG  IN', '--:-- NO RECORD', 'B2 GATE OFFLINE', 'O2 FLOW 03:00'];
        lines.forEach(function (s, i) { g.fillText(s, 16, 66 + i * 28); });
        g.fillStyle = 'rgba(255,170,60,.85)';
        g.fillRect(160, 214, 78, 8);
        g.fillStyle = 'rgba(82,243,192,.7)';
        g.fillRect(16, 214, 110, 8);
        g.fillStyle = 'rgba(0,0,0,.2)';
        for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
      });

      const gaugeTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#12191c';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#343d41';
        g.lineWidth = 5;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.beginPath();
        g.arc(128, 128, 88, 0, Math.PI * 2);
        g.fillStyle = '#07110f';
        g.fill();
        g.strokeStyle = '#55706d';
        g.lineWidth = 4;
        g.stroke();
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI * 0.75 + (Math.PI * 1.5) * (i / 10);
          const x1 = 128 + Math.cos(a) * 72;
          const y1 = 128 + Math.sin(a) * 72;
          const x2 = 128 + Math.cos(a) * 84;
          const y2 = 128 + Math.sin(a) * 84;
          g.strokeStyle = i >= 8 ? '#e05a3a' : '#9db7b0';
          g.lineWidth = 3;
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        }
        const na = Math.PI * 0.75 + Math.PI * 1.5 * 0.4;
        g.strokeStyle = '#e0703e';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(128, 128);
        g.lineTo(128 + Math.cos(na) * 66, 128 + Math.sin(na) * 66);
        g.stroke();
        g.fillStyle = '#d8d2c0';
        g.beginPath(); g.arc(128, 128, 8, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#7de3c6';
        g.font = 'bold 19px monospace';
        g.fillText('O2', 112, 226);
        g.fillStyle = 'rgba(125,227,198,.75)';
        g.font = '14px monospace';
        g.fillText('40%', 102, 52);
      });

      const clockTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#11171a';
        g.fillRect(0, 0, w, h);
        g.beginPath();
        g.arc(128, 128, 102, 0, Math.PI * 2);
        g.fillStyle = '#d3cab2';
        g.fill();
        g.strokeStyle = '#2a2c29';
        g.lineWidth = 8;
        g.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2) * (i / 12);
          const x1 = 128 + Math.cos(a) * 82;
          const y1 = 128 + Math.sin(a) * 82;
          const x2 = 128 + Math.cos(a) * 94;
          const y2 = 128 + Math.sin(a) * 94;
          g.strokeStyle = '#20231f';
          g.lineWidth = i % 3 === 0 ? 6 : 3;
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        }
        const ha = (Math.PI * 2) * ((22 + 40 / 60) % 12) / 12 - Math.PI / 2;
        const ma = (Math.PI * 2) * (40 / 60) - Math.PI / 2;
        g.strokeStyle = '#1b1d1a';
        g.lineWidth = 8;
        g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(ha) * 48, 128 + Math.sin(ha) * 48); g.stroke();
        g.lineWidth = 5;
        g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(ma) * 74, 128 + Math.sin(ma) * 74); g.stroke();
        g.fillStyle = '#8d2f22';
        g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
      });

      const calendarTex = canvasTex(256, 300, function (g, w, h) {
        g.fillStyle = '#e4dcc7';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#8f2d1c';
        g.fillRect(0, 0, w, 64);
        g.fillStyle = '#f0e7d2';
        g.font = 'bold 26px serif';
        g.fillText('DAY', 20, 42);
        g.fillStyle = '#22211d';
        g.font = 'bold 112px Georgia, serif';
        g.fillText('400', 36, 180);
        g.strokeStyle = 'rgba(60,52,40,.38)';
        g.lineWidth = 1;
        for (let y = 204; y < h - 10; y += 22) {
          g.beginPath(); g.moveTo(18, y); g.lineTo(w - 18, y); g.stroke();
        }
        g.fillStyle = 'rgba(143,45,28,.8)';
        g.fillRect(18, h - 22, 118, 6);
      });

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.88, metalness: 0.22 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.16 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x1b2023, roughness: 0.92, metalness: 0.12 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x4a5459, roughness: 0.55, metalness: 0.68 });
      const matDark = new T.MeshStandardMaterial({ color: 0x262d30, roughness: 0.7, metalness: 0.48 });
      const matRust = new T.MeshStandardMaterial({ color: 0x6a4430, roughness: 0.86, metalness: 0.35 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.42, metalness: 0.85 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd9d2bc, roughness: 0.92, metalness: 0.02 });
      const matHazard = new T.MeshStandardMaterial({ map: hazardTex, roughness: 0.68, metalness: 0.3 });
      const matScreen1 = new T.MeshBasicMaterial({ map: screenTexture(5, 'VENT CTRL  L1'), toneMapped: false });
      const matScreen2 = new T.MeshBasicMaterial({ map: screenTexture(12, 'AIRFLOW MON'), toneMapped: false });
      const matScreen3 = new T.MeshBasicMaterial({ map: screenTexture(21, 'O2 RESERVE'), toneMapped: false });
      const matScreen4 = new T.MeshBasicMaterial({ map: screenTexture(33, 'B2 GATE'), toneMapped: false });
      const matTerminal = new T.MeshBasicMaterial({ map: terminalTex, toneMapped: false });
      const matGauge = new T.MeshBasicMaterial({ map: gaugeTex, toneMapped: false });
      const matClock = new T.MeshBasicMaterial({ map: clockTex, toneMapped: false });
      const matCalendar = new T.MeshBasicMaterial({ map: calendarTex, toneMapped: false });
      const matColdGlow = new T.MeshBasicMaterial({ color: 0xd6ecf7, toneMapped: false });
      const matRedGlow = new T.MeshBasicMaterial({ color: 0xff3b2f, toneMapped: false });
      const matGreenGlow = new T.MeshBasicMaterial({ color: 0x4df0b5, toneMapped: false });
      const matAmberGlow = new T.MeshBasicMaterial({ color: 0xffab3d, toneMapped: false });
      const matDeadScreen = new T.MeshBasicMaterial({ color: 0x090d10 });
      const matGlass = new T.MeshStandardMaterial({ color: 0x0f1618, roughness: 0.18, metalness: 0.6 });

      /* ---------- 房间外壳 ---------- */

      plane(10.4, 7.6, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(10.4, 7.6, matCeil, 0, 3.2, 0, Math.PI / 2);
      box(10.56, 3.2, 0.16, matWall, 0, 1.6, -3.88);
      box(10.56, 3.2, 0.16, matWall, 0, 1.6, 3.88);
      box(0.16, 3.2, 7.92, matWall, -5.28, 1.6, 0);
      box(0.16, 3.2, 7.92, matWall, 5.28, 1.6, 0);

      box(10.1, 0.12, 0.06, matDark, 0, 0.1, -3.78);
      box(10.1, 0.12, 0.06, matDark, 0, 0.1, 3.78);
      box(0.06, 0.12, 7.5, matDark, -5.18, 0.1, 0);
      box(0.06, 0.12, 7.5, matDark, 5.18, 0.1, 0);

      box(8.6, 0.012, 0.16, matHazard, 0, 0.012, -1.95);
      box(0.16, 0.012, 4.6, matHazard, -3.95, 0.012, -0.6);

      box(10.4, 0.16, 0.2, matDark, 0, 3.06, -2.2);
      box(10.4, 0.16, 0.2, matDark, 0, 3.06, 0);
      box(10.4, 0.16, 0.2, matDark, 0, 3.06, 2.2);

      cyl(0.085, 0.085, 9.6, 12, matRust, 0, 2.86, -3.58, 0, 0, Math.PI / 2);
      cyl(0.055, 0.055, 9.6, 10, matSteel, 0, 2.68, -3.63, 0, 0, Math.PI / 2);
      cyl(0.075, 0.075, 6.8, 12, matSteel, 5.0, 2.84, 0, Math.PI / 2);
      cyl(0.05, 0.05, 2.7, 10, matRust, 4.88, 0, -3.45, 0, 0, 0);

      const lightA = box(1.6, 0.06, 0.26, matDark, -2.3, 3.08, 0.6);
      box(1.46, 0.018, 0.17, matColdGlow, -2.3, 3.04, 0.6);
      const lightB = box(1.6, 0.06, 0.26, matDark, 2.3, 3.08, -0.9);
      box(1.46, 0.018, 0.17, matColdGlow, 2.3, 3.04, -0.9);

      const hemi = new T.HemisphereLight(0x9db8c8, 0x14110e, 0.7);
      group.add(hemi);
      const pA = new T.PointLight(0xd2e6f3, 22, 14, 2);
      pA.position.set(-2.3, 2.92, 0.6);
      group.add(pA);
      const pB = new T.PointLight(0xd2e6f3, 20, 14, 2);
      pB.position.set(2.3, 2.92, -0.9);
      group.add(pB);

      /* ---------- 北墙：总控台 / 气闸终端 / 氧气表 / 台钟 ---------- */

      box(4.9, 0.88, 0.86, matSteel, 0, 0.44, -3.12);
      box(4.6, 0.62, 0.04, matDark, 0, 0.46, -2.68);
      for (let i = 0; i < 5; i++) {
        box(0.72, 0.025, 0.012, matSteel, -1.7 + i * 0.85, 0.2, -2.655);
      }
      box(5.02, 0.08, 1.16, matDark, 0, 0.93, -3.14);
      box(4.86, 0.22, 0.22, matSteel, 0, 1.09, -3.62);
      box(4.46, 0.025, 0.025, matAmberGlow, 0, 1.0, -2.56);

      const frames = [-1.66, -0.55, 0.56, 1.67];
      const screens = [matScreen1, matScreen2, matScreen3, matScreen4];
      frames.forEach(function (x, i) {
        box(1.02, 0.66, 0.08, matDark, x, 1.54, -3.53, -0.06);
        plane(0.88, 0.54, screens[i], x, 1.54, -3.47, -0.06);
        box(0.04, 0.04, 0.04, i === 2 ? matAmberGlow : matGreenGlow, x + 0.42, 1.25, -3.48);
      });
      for (let i = 0; i < 8; i++) {
        box(0.08, 0.025, 0.05, i % 3 === 0 ? matRedGlow : matGreenGlow, -1.5 + i * 0.4, 0.98, -2.62);
      }
      box(0.56, 0.03, 0.19, matDark, -1.25, 0.99, -2.95);
      box(0.56, 0.03, 0.19, matDark, 0.45, 0.99, -2.95);
      cyl(0.035, 0.035, 0.05, 10, matSteel, 1.35, 0.99, -2.9);
      box(0.24, 0.018, 0.3, matPaper, -0.55, 0.98, -2.88, 0, 0.16, 0);
      box(0.24, 0.018, 0.3, matPaper, -0.5, 1.0, -2.85, 0, -0.1, 0);

      box(0.96, 0.8, 0.12, matDark, -3.85, 1.55, -3.72);
      plane(0.8, 0.58, matTerminal, -3.85, 1.6, -3.65);
      box(0.22, 0.07, 0.04, matAmberGlow, -3.85, 1.2, -3.65);
      box(0.22, 0.05, 0.03, matGreenGlow, -3.85, 1.1, -3.66);

      plane(0.52, 0.52, matGauge, 3.15, 1.95, -3.76);
      const gaugeRing = new T.Mesh(new T.TorusGeometry(0.255, 0.014, 8, 32), matSteel);
      gaugeRing.position.set(3.15, 1.95, -3.74);
      group.add(gaugeRing);

      plane(0.42, 0.42, matClock, -2.92, 2.18, -3.76);
      const clockRing = new T.Mesh(new T.TorusGeometry(0.205, 0.012, 8, 28), matDark);
      clockRing.position.set(-2.92, 2.18, -3.74);
      group.add(clockRing);

      const consoleGlow = new T.PointLight(0x3be2a8, 2.6, 4.5, 2);
      consoleGlow.position.set(0, 1.56, -2.95);
      group.add(consoleGlow);

      /* ---------- 东墙：广播台 / 工具箱工作台 / 储物柜 ---------- */

      box(1.9, 0.72, 0.72, matDark, 4.35, 0.36, -1.5);
      box(2.0, 0.07, 0.82, matSteel, 4.35, 0.77, -1.5);
      box(0.56, 0.22, 0.4, matSteel, 4.14, 0.92, -1.52);
      cyl(0.1, 0.1, 0.025, 20, matDark, 4.02, 1.0, -1.64, 0, 0, Math.PI / 2);
      cyl(0.07, 0.07, 0.025, 18, matSteel, 4.02, 1.0, -1.4, 0, 0, Math.PI / 2);
      box(0.05, 0.14, 0.2, matGreenGlow, 3.85, 0.94, -1.52);
      cyl(0.015, 0.015, 0.33, 8, matDark, 4.52, 0.98, -1.38);
      cyl(0.055, 0.055, 0.14, 12, matDark, 4.5, 1.17, -1.38, 0, 0, 0.35);
      cyl(0.04, 0.04, 0.02, 12, matPaper, 4.58, 0.8, -1.74);

      box(0.12, 0.62, 0.44, matDark, 5.12, 1.88, -1.5);
      cyl(0.11, 0.11, 0.04, 18, matSteel, 5.04, 1.98, -1.5, 0, 0, Math.PI / 2);
      cyl(0.06, 0.06, 0.04, 16, matDark, 5.035, 1.98, -1.5, 0, 0, Math.PI / 2);
      cyl(0.08, 0.08, 0.04, 18, matSteel, 5.04, 1.72, -1.5, 0, 0, Math.PI / 2);
      box(0.05, 0.05, 0.05, matAmberGlow, 5.05, 2.24, -1.5);

      box(0.62, 0.82, 1.2, matDark, 4.88, 0.41, 0.5);
      box(0.72, 0.06, 1.3, matSteel, 4.82, 0.85, 0.5);
      box(0.5, 0.24, 0.34, matRust, 4.68, 1.0, 0.42);
      box(0.52, 0.06, 0.36, matRust, 4.67, 1.12, 0.42, 0, 0, -0.16);
      box(0.05, 0.08, 0.12, matSteel, 4.42, 1.02, 0.42);
      cyl(0.022, 0.022, 0.62, 8, matSteel, 4.66, 0.91, 0.88, Math.PI / 2);
      box(0.32, 0.16, 0.22, matDark, 4.72, 0.96, 0.02);

      box(0.55, 2.0, 0.82, matSteel, 4.9, 1.0, 1.85);
      for (let i = 0; i < 3; i++) {
        box(0.02, 0.04, 0.56, matDark, 4.62, 1.62 - i * 0.1, 1.85);
        box(0.02, 0.04, 0.56, matDark, 4.62, 0.8 - i * 0.1, 1.85);
      }
      box(0.02, 0.15, 0.03, matSteel, 4.61, 1.05, 1.62);
      box(0.02, 0.15, 0.03, matSteel, 4.61, 1.05, 2.08);

      /* ---------- 西墙：B2 应急梯门 ---------- */

      box(0.14, 0.12, 1.42, matSteel, -5.12, 2.24, -0.7);
      box(0.14, 2.28, 0.11, matSteel, -5.12, 1.12, -1.37);
      box(0.14, 2.28, 0.11, matSteel, -5.12, 1.12, -0.03);
      box(0.04, 0.16, 1.32, matHazard, -5.16, 2.2, -0.7);
      box(0.1, 2.16, 1.08, matSteel, -5.16, 1.08, -0.7);
      box(0.05, 0.06, 0.98, matDark, -5.09, 1.68, -0.7);
      box(0.05, 0.06, 0.98, matDark, -5.09, 1.05, -0.7);
      box(0.05, 0.06, 0.98, matDark, -5.09, 0.42, -0.7);
      box(0.08, 0.07, 0.88, matBrass, -5.04, 1.06, -0.7);
      box(0.08, 0.26, 0.16, matDark, -5.16, 2.42, -0.7);
      box(0.04, 0.16, 0.1, matRedGlow, -5.1, 2.42, -0.7);
      const redLight = new T.PointLight(0xff3a2b, 3.4, 4.5, 2);
      redLight.position.set(-4.8, 2.34, -0.7);
      group.add(redLight);

      box(0.1, 0.38, 0.28, matDark, -5.12, 1.38, 0.16);
      box(0.03, 0.2, 0.18, matDeadScreen, -5.06, 1.44, 0.16);
      box(0.03, 0.05, 0.05, matRedGlow, -5.05, 1.27, 0.23);
      cyl(0.038, 0.038, 0.05, 14, matBrass, -5.08, 1.2, 0.16, 0, 0, Math.PI / 2);
      box(0.03, 0.34, 0.06, matSteel, -5.07, 1.22, 0.16);

      /* ---------- 总管办公桌与台历 ---------- */

      box(1.75, 0.06, 0.85, matSteel, 1.15, 0.78, 0.55);
      box(1.6, 0.68, 0.7, matDark, 1.15, 0.38, 0.55);
      for (let i = 0; i < 3; i++) {
        box(1.34, 0.015, 0.02, matSteel, 1.15, 0.62 - i * 0.19, 0.91);
      }
      box(0.03, 0.16, 0.03, matSteel, 1.15, 0.52, 0.94);
      cyl(0.04, 0.04, 0.035, 12, matBrass, 1.64, 0.6, 0.94, Math.PI / 2);
      box(0.11, 0.1, 0.01, matAmberGlow, 1.34, 0.64, 0.925);

      box(0.36, 0.42, 0.06, matDark, 0.62, 1.02, 0.62, -0.22);
      plane(0.32, 0.38, matCalendar, 0.62, 1.02, 0.655, -0.22);

      cyl(0.03, 0.12, 0.16, 14, matDark, 1.78, 1.02, 0.32);
      cyl(0.02, 0.02, 0.26, 8, matSteel, 1.78, 0.92, 0.32);
      cyl(0.1, 0.12, 0.03, 16, matDark, 1.78, 0.82, 0.32);
      const lampLight = new T.PointLight(0xffb266, 3.2, 3.8, 2);
      lampLight.position.set(1.68, 1.14, 0.48);
      group.add(lampLight);
      box(0.24, 0.012, 0.32, matPaper, 1.0, 0.82, 0.78, 0, 0.22);
      box(0.22, 0.012, 0.3, matPaper, 1.05, 0.835, 0.74, 0, -0.14);
      cyl(0.045, 0.035, 0.1, 12, matSteel, 1.48, 0.87, 0.74);

      box(0.5, 0.06, 0.5, matDark, 1.15, 0.5, -0.2);
      box(0.5, 0.56, 0.06, matDark, 1.15, 0.78, -0.44);
      cyl(0.04, 0.04, 0.46, 10, matSteel, 1.15, 0.24, -0.2);
      cyl(0.26, 0.28, 0.04, 18, matDark, 1.15, 0.03, -0.2);

      /* ---------- 南墙出口门与角落物资 ---------- */

      box(1.34, 0.11, 0.14, matSteel, 0, 2.22, 3.74);
      box(0.12, 2.22, 0.14, matSteel, -0.67, 1.11, 3.74);
      box(0.12, 2.22, 0.14, matSteel, 0.67, 1.11, 3.74);
      box(1.12, 2.1, 0.08, matSteel, 0, 1.05, 3.76);
      box(0.04, 0.88, 0.06, matRust, -0.32, 1.02, 3.7);
      box(0.04, 0.88, 0.06, matRust, 0.32, 1.02, 3.7);
      box(0.22, 0.05, 0.04, matAmberGlow, 0, 2.35, 3.7);

      [-3.25, 3.25].forEach(function (x, i) {
        box(1.26, 0.1, 0.12, matDark, x, 2.16, 3.74);
        box(0.1, 2.16, 0.12, matDark, x - 0.63, 1.08, 3.74);
        box(0.1, 2.16, 0.12, matDark, x + 0.63, 1.08, 3.74);
        box(1.06, 2.08, 0.08, i === 0 ? matRust : matDark, x, 1.04, 3.76);
        box(0.18, 0.14, 0.04, i === 0 ? matAmberGlow : matGreenGlow, x, 2.28, 3.7);
        box(0.74, 0.03, 0.04, matSteel, x, 2.1, 3.71);
      });

      box(1.0, 0.72, 0.78, matRust, -4.45, 0.36, 3.0);
      box(0.9, 0.62, 0.7, matSteel, -4.42, 1.02, 3.03, 0, 0.12);
      box(1.02, 0.09, 0.05, matAmberGlow, -4.45, 0.72, 2.6);
      box(0.94, 0.07, 0.05, matAmberGlow, -4.42, 1.34, 2.64);
      box(0.56, 0.5, 0.56, matDark, -3.92, 0.25, 2.52);
      cyl(0.28, 0.28, 0.56, 16, matSteel, -3.92, 0.25, 2.52, 0, 0, Math.PI / 2);

      /* ---------- 顶部装饰与氛围灯光 ---------- */

      box(0.08, 2.95, 0.08, matSteel, -5.1, 1.5, 1.5);
      box(0.08, 2.95, 0.08, matSteel, -5.1, 1.5, 2.6);
      box(0.3, 0.45, 0.2, matDark, 4.75, 2.1, 2.9);
      for (let i = 0; i < 4; i++) {
        box(0.03, 0.03, 0.03, i % 2 ? matGreenGlow : matAmberGlow, 4.57, 2.24 - i * 0.08, 2.86);
      }
      const amberLight = new T.PointLight(0xff9d3a, 2.2, 5.5, 2);
      amberLight.position.set(4.4, 2.3, 1.2);
      group.add(amberLight);
      const corridorLight = new T.PointLight(0xbfd9e6, 8, 8, 2);
      corridorLight.position.set(0, 2.7, 3.2);
      group.add(corridorLight);

      return group;
    }
  });
})(window);
