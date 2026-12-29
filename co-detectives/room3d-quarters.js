/* 合议侦探 · 生活舱 3D 场景定义（原型） */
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
    id: 'quarters',
    bounds: { minX: -4.4, maxX: 4.4, minZ: -3.2, maxZ: 3.2, height: 3.0 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 2.65, yaw: 0, pitch: -3 },
    fog: { color: 0x120d09, density: 0.02 },
    colliders: [
      { minX: -4.4, maxX: -3.36, minZ: -2.72, maxZ: -0.58 },
      { minX: -4.4, maxX: -3.36, minZ: -0.22, maxZ: 1.92 },
      { minX: 3.6, maxX: 4.4, minZ: -1.52, maxZ: -0.58 },
      { minX: 3.68, maxX: 4.4, minZ: -2.95, maxZ: -2.15 },
      { minX: 3.84, maxX: 4.4, minZ: 1.06, maxZ: 2.44 },
      { minX: 0.85, maxX: 2.45, minZ: 0.78, maxZ: 2.12 }
    ],
    anchors: {
      'quarters-powerbox': { x: 4.08, y: 1.46, z: -2.55 },
      'quarters-purifier': { x: 3.56, y: 1.5, z: -1.05 },
      'quarters-he-locker': { x: -3.3, y: 1.62, z: -1.65 },
      'quarters-shen-bunk': { x: -3.3, y: 1.6, z: 0.9 },
      'quarters-gui-bunk': { x: 3.82, y: 1.52, z: 1.68 },
      'quarters-board': { x: -0.6, y: 1.52, z: -3.04 }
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
        const r = rng(41);
        g.fillStyle = '#3a332b';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 650; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,236,200,' + (r() * 0.05).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.12).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
        }
        for (let i = 0; i < 4; i++) {
          const x = r() * w;
          const y = r() * h;
          const rad = 24 + r() * 44;
          const gr = g.createRadialGradient(x, y, 2, x, y, rad);
          gr.addColorStop(0, 'rgba(12,9,6,.35)');
          gr.addColorStop(1, 'rgba(12,9,6,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        g.strokeStyle = 'rgba(0,0,0,.38)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 128); g.lineTo(w, 128);
        g.moveTo(128, 0); g.lineTo(128, h);
        g.stroke();
        g.strokeStyle = 'rgba(255,240,210,.05)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, 130); g.lineTo(w, 130);
        g.moveTo(130, 0); g.lineTo(130, h);
        g.stroke();
        g.strokeStyle = 'rgba(20,14,9,.32)';
        g.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
          let x = r() * w;
          let y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 3; k++) {
            x += (r() - 0.5) * 36;
            y += (r() - 0.5) * 30;
            g.lineTo(x, y);
          }
          g.stroke();
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(5, 4);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(57);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#4b3d30');
        gr.addColorStop(0.5, '#3d3329');
        gr.addColorStop(1, '#251f1a');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,225,180,.035)' : 'rgba(0,0,0,.09)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        g.strokeStyle = 'rgba(0,0,0,.4)';
        g.lineWidth = 2;
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.beginPath(); g.moveTo(0, 154); g.lineTo(w, 154); g.stroke();
        g.strokeStyle = 'rgba(255,225,180,.05)';
        g.lineWidth = 1;
        for (let x = 2; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        }
        g.beginPath(); g.moveTo(0, 156); g.lineTo(w, 156); g.stroke();
        for (let x = 14; x < w; x += 128) {
          for (let y = 14; y < h; y += 56) {
            g.fillStyle = 'rgba(0,0,0,.32)';
            g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,235,200,.07)';
            g.beginPath(); g.arc(x - 0.6, y - 0.6, 1.1, 0, Math.PI * 2); g.fill();
          }
        }
        for (let i = 0; i < 7; i++) {
          const x = 26 + r() * (w - 52);
          const len = 30 + r() * 70;
          const gr2 = g.createLinearGradient(0, 154, 0, 154 + len);
          gr2.addColorStop(0, 'rgba(120,74,40,.38)');
          gr2.addColorStop(1, 'rgba(120,74,40,0)');
          g.fillStyle = gr2;
          g.fillRect(x, 154, 3 + r() * 5, len);
        }
      });

      const hazardTex = canvasTex(128, 32, function (g, w, h) {
        g.fillStyle = '#17120c';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c59634';
        for (let x = -32; x < w + 32; x += 32) {
          g.beginPath();
          g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0);
          g.closePath();
          g.fill();
        }
      });
      hazardTex.wrapS = hazardTex.wrapT = T.RepeatWrapping;
      hazardTex.repeat.set(3, 1);

      const rugTex = canvasTex(512, 384, function (g, w, h) {
        g.fillStyle = '#5c2f24';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#c49a57';
        g.lineWidth = 10;
        g.strokeRect(14, 14, w - 28, h - 28);
        g.strokeStyle = '#3a2018';
        g.lineWidth = 6;
        g.strokeRect(34, 34, w - 68, h - 68);
        g.strokeStyle = 'rgba(214,177,104,.7)';
        g.lineWidth = 3;
        for (let x = 70; x < w - 50; x += 62) {
          g.beginPath();
          g.moveTo(x, 70); g.lineTo(x + 32, h / 2); g.lineTo(x, h - 70); g.lineTo(x - 32, h / 2);
          g.closePath();
          g.stroke();
        }
        const r = rng(71);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,220,170,.05)' : 'rgba(0,0,0,.1)';
          g.fillRect(r() * w, r() * h, 2, 2);
        }
      });

      const boardTex = canvasTex(1024, 480, function (g, w, h) {
        const r = rng(83);
        /* 软木板底 */
        g.fillStyle = '#a57a4b';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(90,58,30,.28)' : 'rgba(220,180,120,.22)';
          g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2);
        }
        g.strokeStyle = '#3c2a1a';
        g.lineWidth = 18;
        g.strokeRect(9, 9, w - 18, h - 18);

        /* 配给表主纸张 */
        g.save();
        g.translate(70, 46);
        g.rotate(-0.015);
        g.fillStyle = '#efe6cf';
        g.shadowColor = 'rgba(0,0,0,.35)';
        g.shadowBlur = 12;
        g.shadowOffsetX = 4;
        g.shadowOffsetY = 5;
        g.fillRect(0, 0, 560, 372);
        g.shadowColor = 'transparent';
        g.fillStyle = '#8f2d1c';
        g.fillRect(0, 0, 560, 64);
        g.fillStyle = '#f4ead4';
        g.font = 'bold 34px sans-serif';
        g.fillText('生活区配给表', 22, 44);
        g.font = 'bold 20px monospace';
        g.fillStyle = 'rgba(244,234,212,.85)';
        g.fillText('RATION / L1', 400, 42);
        /* 表格 */
        g.strokeStyle = 'rgba(60,48,32,.55)';
        g.lineWidth = 2;
        const cols = [22, 200, 330, 442, 540];
        const rows = [64, 112, 160, 208, 256, 304, 352];
        for (let i = 0; i < rows.length; i++) {
          g.beginPath(); g.moveTo(22, rows[i]); g.lineTo(540, rows[i]); g.stroke();
        }
        for (let i = 0; i < cols.length; i++) {
          g.beginPath(); g.moveTo(cols[i], 64); g.lineTo(cols[i], 372); g.stroke();
        }
        g.fillStyle = '#3a2f22';
        g.font = 'bold 20px sans-serif';
        const heads = ['姓名', '铺位', '氧配额', '备注'];
        for (let i = 0; i < 4; i++) g.fillText(heads[i], cols[i] + 12, 94);
        g.font = '19px sans-serif';
        g.fillStyle = '#332a20';
        const names = ['何工', '沈棠', '阿贵', '陆衡'];
        const bunks = ['03', '05', '07', '01'];
        const quota = ['100%', '100%', '100%', '100%'];
        for (let i = 0; i < 4; i++) {
          g.fillStyle = '#332a20';
          g.fillText(names[i], cols[0] + 12, 142 + i * 48);
          g.fillText(bunks[i], cols[1] + 12, 142 + i * 48);
          g.fillStyle = 'rgba(51,42,32,.6)';
          g.fillText(quota[i], cols[2] + 12, 142 + i * 48);
          /* 红笔划掉原配额 */
          g.strokeStyle = '#b02c1c';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(cols[2] + 8, 136 + i * 48);
          g.lineTo(cols[2] + 86, 136 + i * 48);
          g.stroke();
        }
        /* 红笔批注 */
        g.fillStyle = '#a82719';
        g.font = 'bold 30px sans-serif';
        g.fillText('氧配额 -40%', 230, 340);
        g.strokeStyle = '#a82719';
        g.lineWidth = 5;
        g.beginPath();
        g.ellipse(330, 330, 150, 30, -0.03, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = '#7a2418';
        g.font = 'bold 22px sans-serif';
        g.fillText('陆衡', 456, 410);
        g.restore();

        /* 右侧小纸条 */
        g.save();
        g.translate(680, 58);
        g.rotate(0.03);
        g.fillStyle = '#e7ddc2';
        g.fillRect(0, 0, 280, 150);
        g.fillStyle = '#3a3023';
        g.font = 'bold 23px sans-serif';
        g.fillText('夜间供水时段', 18, 40);
        g.font = '17px monospace';
        g.fillStyle = 'rgba(58,48,35,.78)';
        g.fillText('22:00 - 23:00', 18, 76);
        g.fillText('05:00 - 06:00', 18, 104);
        g.fillStyle = 'rgba(168,39,25,.85)';
        g.fillText('设备优先', 172, 132);
        g.restore();

        /* 右下便签与红笔 */
        g.save();
        g.translate(706, 242);
        g.rotate(-0.04);
        g.fillStyle = '#e3d4a8';
        g.fillRect(0, 0, 240, 170);
        g.fillStyle = '#3a3023';
        g.font = 'bold 22px sans-serif';
        g.fillText('B2 设备运行', 16, 38);
        g.fillText('优先保障！', 16, 68);
        g.font = '16px sans-serif';
        g.fillStyle = 'rgba(58,48,35,.75)';
        g.fillText('非必要勿动旁路', 16, 104);
        g.fillStyle = '#a82719';
        g.font = 'bold 26px sans-serif';
        g.fillText('! !', 188, 148);
        g.restore();

        /* 图钉 */
        const pins = [[70, 46], [630, 46], [906, 58], [706, 242], [946, 412]];
        pins.forEach(function (p, i) {
          g.fillStyle = i % 2 ? '#d6b25e' : '#c23c2a';
          g.beginPath();
          g.arc(p[0], p[1], 11, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,.35)';
          g.beginPath();
          g.arc(p[0] - 3, p[1] - 3, 3.5, 0, Math.PI * 2);
          g.fill();
        });
        /* 红色连线 */
        g.strokeStyle = 'rgba(178,46,30,.65)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(630, 46); g.quadraticCurveTo(740, 150, 706, 242);
        g.moveTo(906, 58); g.quadraticCurveTo(900, 180, 946, 412);
        g.stroke();
      });

      const boardLabelTex = canvasTex(512, 64, function (g, w, h) {
        g.fillStyle = '#1d1711';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#e5c47c';
        g.font = 'bold 34px sans-serif';
        g.textAlign = 'center';
        g.fillText('公 告 板 · NOTICE', w / 2, 44);
      });

      const purifierTex = canvasTex(320, 360, function (g, w, h) {
        g.fillStyle = '#182526';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#3b5d5c';
        g.lineWidth = 8;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = '#0a1717';
        g.fillRect(24, 24, w - 48, 96);
        g.fillStyle = '#6ef0d2';
        g.font = 'bold 26px monospace';
        g.fillText('PURE', 38, 62);
        g.font = 'bold 34px monospace';
        g.fillText('净水', 38, 102);
        g.fillStyle = 'rgba(110,240,210,.72)';
        g.font = '16px monospace';
        g.fillText('TDS 012', 190, 62);
        g.fillText('FLOW OK', 190, 86);
        /* 水位与指示灯 */
        g.strokeStyle = '#3b5d5c';
        g.lineWidth = 3;
        g.beginPath(); g.arc(160, 190, 48, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#6ef0d2';
        g.lineWidth = 5;
        g.beginPath(); g.arc(160, 190, 48, -Math.PI * 0.5, Math.PI * 0.75); g.stroke();
        g.fillStyle = '#8ff5df';
        g.font = 'bold 22px monospace';
        g.fillText('82%', 140, 198);
        for (let i = 0; i < 5; i++) {
          g.fillStyle = i < 4 ? '#5be0c0' : '#8a6a3c';
          g.fillRect(44 + i * 46, 276, 34, 16);
        }
        g.fillStyle = 'rgba(255,176,84,.88)';
        g.font = '14px monospace';
        g.fillText('FILTER 02 / REPLACE SOON', 38, 330);
        g.fillStyle = 'rgba(0,0,0,.16)';
        for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
      });

      const powerTex = canvasTex(320, 360, function (g, w, h) {
        g.fillStyle = '#272a2a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#555b59';
        g.lineWidth = 8;
        g.strokeRect(8, 8, w - 16, h - 16);
        /* 警示条 */
        g.fillStyle = '#c99a36';
        g.fillRect(18, 20, w - 36, 46);
        g.fillStyle = '#1a1711';
        g.font = 'bold 27px sans-serif';
        g.fillText('应急配电', 30, 55);
        g.fillStyle = '#f3e6c0';
        g.font = 'bold 16px monospace';
        g.fillText('EMERG', 224, 52);
        /* 闪电标识 */
        g.fillStyle = '#d8b34c';
        g.beginPath();
        g.moveTo(64, 92); g.lineTo(40, 148); g.lineTo(64, 148); g.lineTo(52, 192);
        g.lineTo(92, 132); g.lineTo(66, 132); g.lineTo(78, 92);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(216,179,76,.85)';
        g.font = 'bold 16px monospace';
        g.fillText('DANGER 220V', 116, 154);
        /* 保险丝位 */
        g.fillStyle = '#121515';
        g.fillRect(32, 210, 256, 88);
        g.strokeStyle = '#4d5a57';
        g.lineWidth = 3;
        g.strokeRect(32, 210, 256, 88);
        g.fillStyle = '#d8b34c';
        g.fillRect(52, 236, 86, 34);
        g.fillStyle = '#3a2d14';
        g.font = 'bold 18px sans-serif';
        g.fillText('FUSE', 66, 260);
        g.fillStyle = '#151a19';
        g.strokeStyle = '#55605e';
        g.strokeRect(164, 236, 96, 34);
        g.fillStyle = 'rgba(120,132,128,.7)';
        g.font = '15px monospace';
        g.fillText('SPARE', 184, 258);
        g.fillStyle = '#6ef0b8';
        g.beginPath(); g.arc(58, 326, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ff5540';
        g.beginPath(); g.arc(84, 326, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(110,240,184,.78)';
        g.font = '14px monospace';
        g.fillText('MAIN / DOOR LOCK', 106, 332);
      });

      function namePlateTex(name, no) {
        return canvasTex(256, 96, function (g, w, h) {
          g.fillStyle = '#d9c69c';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#5a4226';
          g.lineWidth = 6;
          g.strokeRect(4, 4, w - 8, h - 8);
          g.fillStyle = '#2c2418';
          g.font = 'bold 38px sans-serif';
          g.fillText(name, 18, 62);
          g.fillStyle = '#8a2b1c';
          g.font = 'bold 30px monospace';
          g.fillText(no, 190, 60);
        });
      }

      const photoTex = canvasTex(160, 200, function (g, w, h) {
        g.fillStyle = '#d9cdb4';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#b8a98e';
        g.fillRect(10, 10, w - 20, h - 20);
        /* 简笔遗照 */
        g.fillStyle = '#6d5c4a';
        g.beginPath(); g.arc(w / 2, 84, 30, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#8d7a63';
        g.beginPath(); g.arc(w / 2, 78, 24, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(w / 2, 58, 16, Math.PI, Math.PI * 2); g.fill();
        g.fillStyle = '#6e5b49';
        g.beginPath();
        g.moveTo(w / 2 - 46, h - 18);
        g.quadraticCurveTo(w / 2, 112, w / 2 + 46, h - 18);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(50,36,22,.7)';
        g.font = 'bold 17px sans-serif';
        g.textAlign = 'center';
        g.fillText('阿宁', w / 2, h - 26);
      });

      const adGuiLabelTex = canvasTex(256, 96, function (g, w, h) {
        g.fillStyle = '#171310';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#e0b45c';
        g.font = 'bold 42px monospace';
        g.fillText('07', 22, 66);
        g.fillStyle = '#c9a052';
        g.font = 'bold 28px sans-serif';
        g.fillText('阿贵', 116, 64);
      });

      const signTex = canvasTex(320, 96, function (g, w, h) {
        g.fillStyle = '#1e1b16';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#8a7a5a';
        g.lineWidth = 4;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#e6d7b5';
        g.font = 'bold 34px sans-serif';
        g.fillText('L1 · 生活舱', 38, 60);
        g.fillStyle = '#c7a45c';
        g.font = '16px monospace';
        g.fillText('QUARTERS', 202, 56);
      });

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.16 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0.12 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x231e18, roughness: 0.94, metalness: 0.1 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x4f4b43, roughness: 0.58, metalness: 0.62 });
      const matDark = new T.MeshStandardMaterial({ color: 0x24211c, roughness: 0.74, metalness: 0.42 });
      const matRust = new T.MeshStandardMaterial({ color: 0x71462f, roughness: 0.88, metalness: 0.3 });
      const matWood = new T.MeshStandardMaterial({ color: 0x7a5a38, roughness: 0.82, metalness: 0.08 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.44, metalness: 0.8 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd9cfb4, roughness: 0.92, metalness: 0.02 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x6d5a44, roughness: 0.96, metalness: 0.02 });
      const matMattress = new T.MeshStandardMaterial({ color: 0x8e7f66, roughness: 0.95, metalness: 0.02 });
      const matBlanketA = new T.MeshStandardMaterial({ color: 0x4c5b4d, roughness: 0.96, metalness: 0.02 });
      const matBlanketB = new T.MeshStandardMaterial({ color: 0x74505a, roughness: 0.96, metalness: 0.02 });
      const matPillow = new T.MeshStandardMaterial({ color: 0xc3b393, roughness: 0.96, metalness: 0.02 });
      const matHazard = new T.MeshStandardMaterial({ map: hazardTex, roughness: 0.7, metalness: 0.26 });
      const matRug = new T.MeshStandardMaterial({ map: rugTex, roughness: 0.96, metalness: 0.02 });
      const matBoard = new T.MeshBasicMaterial({ map: boardTex });
      const matBoardLabel = new T.MeshBasicMaterial({ map: boardLabelTex });
      const matPurifier = new T.MeshBasicMaterial({ map: purifierTex, toneMapped: false });
      const matPower = new T.MeshBasicMaterial({ map: powerTex, toneMapped: false });
      const matPhoto = new T.MeshBasicMaterial({ map: photoTex });
      const matSign = new T.MeshBasicMaterial({ map: signTex, toneMapped: false });
      const matAdGuiLabel = new T.MeshBasicMaterial({ map: adGuiLabelTex, toneMapped: false });
      const matPlateHe = new T.MeshBasicMaterial({ map: namePlateTex('何工', '03'), toneMapped: false });
      const matPlateShen = new T.MeshBasicMaterial({ map: namePlateTex('沈棠', '05'), toneMapped: false });
      const matWarmGlow = new T.MeshBasicMaterial({ color: 0xffdfae, toneMapped: false });
      const matRedGlow = new T.MeshBasicMaterial({ color: 0xff4a36, toneMapped: false });
      const matGreenGlow = new T.MeshBasicMaterial({ color: 0x63e6b8, toneMapped: false });
      const matAmberGlow = new T.MeshBasicMaterial({ color: 0xffb352, toneMapped: false });
      const matCyanGlow = new T.MeshBasicMaterial({ color: 0x7df0db, toneMapped: false });
      const matGlass = new T.MeshStandardMaterial({ color: 0x163238, roughness: 0.18, metalness: 0.5, transparent: true, opacity: 0.72 });
      const matWater = new T.MeshBasicMaterial({ color: 0x3fb8b0, transparent: true, opacity: 0.8 });

      /* ---------- 房间外壳 ---------- */

      plane(8.8, 6.4, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(8.8, 6.4, matCeil, 0, 3.0, 0, Math.PI / 2);
      box(8.96, 3.0, 0.16, matWall, 0, 1.5, -3.28);
      box(8.96, 3.0, 0.16, matWall, 0, 1.5, 3.28);
      box(0.16, 3.0, 6.72, matWall, -4.48, 1.5, 0);
      box(0.16, 3.0, 6.72, matWall, 4.48, 1.5, 0);

      box(8.6, 0.12, 0.06, matDark, 0, 0.08, -3.18);
      box(8.6, 0.12, 0.06, matDark, 0, 0.08, 3.18);
      box(0.06, 0.12, 6.2, matDark, -4.38, 0.08, 0);
      box(0.06, 0.12, 6.2, matDark, 4.38, 0.08, 0);

      /* 地毯 */
      plane(3.0, 2.0, matRug, -0.75, 0.011, 0.1, -Math.PI / 2);

      /* 天花板横梁 / 管线 */
      for (let i = 0; i < 3; i++) {
        box(8.8, 0.12, 0.16, matDark, 0, 2.9, -2.0 + i * 2.0);
      }
      cyl(0.06, 0.06, 8.4, 10, matRust, 0, 2.78, -2.86, 0, 0, Math.PI / 2);
      cyl(0.045, 0.045, 8.2, 8, matSteel, 0, 2.64, -2.92, 0, 0, Math.PI / 2);
      cyl(0.055, 0.055, 5.6, 10, matSteel, -4.1, 2.7, 0, Math.PI / 2);

      /* 吸顶灯 */
      box(1.25, 0.06, 0.24, matDark, -1.9, 2.94, 0.9);
      box(1.12, 0.018, 0.15, matWarmGlow, -1.9, 2.9, 0.9);
      box(1.25, 0.06, 0.24, matDark, 1.5, 2.94, -1.55);
      box(1.12, 0.018, 0.15, matWarmGlow, 1.5, 2.9, -1.55);

      const hemi = new T.HemisphereLight(0xffdcae, 0x17110b, 0.55);
      group.add(hemi);
      const lightA = new T.PointLight(0xffd2a0, 14, 11, 2);
      lightA.position.set(-1.9, 2.82, 0.9);
      group.add(lightA);
      const lightB = new T.PointLight(0xffd2a0, 13, 11, 2);
      lightB.position.set(1.5, 2.82, -1.55);
      group.add(lightB);

      /* ---------- 西墙：何工与沈棠的上下铺 ---------- */

      function buildBunk(zCenter, plateMat, blanketMat, seed) {
        const z0 = zCenter - 1.0;
        const z1 = zCenter + 1.0;
        /* 床架四柱与横梁 */
        [[-4.32, z0], [-3.42, z0], [-4.32, z1], [-3.42, z1]].forEach(function (p) {
          box(0.06, 2.05, 0.06, matSteel, p[0], 1.025, p[1]);
        });
        box(0.9, 0.06, 0.05, matSteel, -3.87, 2.03, z0);
        box(0.9, 0.06, 0.05, matSteel, -3.87, 2.03, z1);
        box(0.06, 0.08, 2.0, matSteel, -3.42, 2.0, zCenter);
        box(0.06, 0.08, 2.0, matSteel, -3.42, 0.36, zCenter);
        /* 下铺 */
        box(0.86, 0.1, 1.94, matSteel, -3.87, 0.36, zCenter);
        box(0.8, 0.14, 1.86, matMattress, -3.87, 0.48, zCenter);
        box(0.82, 0.08, 1.24, blanketMat, -3.87, 0.58, zCenter + 0.3);
        box(0.72, 0.1, 0.38, matPillow, -3.87, 0.59, zCenter - 0.72);
        /* 上铺 */
        box(0.86, 0.1, 1.94, matSteel, -3.87, 1.4, zCenter);
        box(0.8, 0.14, 1.86, matMattress, -3.87, 1.52, zCenter);
        box(0.82, 0.08, 1.2, blanketMat, -3.87, 1.62, zCenter + 0.32);
        box(0.72, 0.1, 0.38, matPillow, -3.87, 1.63, zCenter - 0.72);
        /* 护栏 */
        box(0.04, 0.04, 1.9, matSteel, -3.42, 1.78, zCenter);
        box(0.04, 0.36, 0.04, matSteel, -3.42, 1.6, zCenter - 0.9);
        box(0.04, 0.36, 0.04, matSteel, -3.42, 1.6, zCenter + 0.9);
        box(0.04, 0.36, 0.04, matSteel, -3.42, 1.6, zCenter);
        /* 梯子（靠过道） */
        box(0.035, 1.95, 0.035, matSteel, -3.34, 0.98, zCenter + 0.72);
        box(0.035, 1.95, 0.035, matSteel, -3.34, 0.98, zCenter + 0.34);
        for (let i = 0; i < 5; i++) {
          box(0.04, 0.035, 0.4, matSteel, -3.34, 0.3 + i * 0.36, zCenter + 0.53);
        }
        /* 床名牌 */
        plane(0.46, 0.17, plateMat, -3.39, 1.88, zCenter - 0.35, 0, Math.PI / 2);
        /* 床底收纳 */
        box(0.6, 0.28, 0.5, matDark, -3.96, 0.2, zCenter - 0.5, 0, 0.18);
        box(0.52, 0.22, 0.42, matRust, -3.9, 0.18, zCenter + 0.45, 0, -0.12);
        box(0.44, 0.18, 0.36, matCloth, -3.9, 0.16, zCenter + 0.05, 0, 0.08);
        /* 小串灯 */
        const r = rng(seed);
        for (let i = 0; i < 4; i++) {
          box(0.03, 0.03, 0.03, (i + seed) % 2 ? matAmberGlow : matWarmGlow, -3.38, 1.98 - r() * 0.08, z0 + 0.2 + i * 0.45);
        }
        /* 床头阅读灯 */
        cyl(0.035, 0.035, 0.06, 10, matBrass, -3.55, 1.82, zCenter - 0.82, 0, 0, Math.PI / 2);
        box(0.05, 0.12, 0.12, matWarmGlow, -3.5, 1.82, zCenter - 0.82);
      }

      buildBunk(-1.65, matPlateHe, matBlanketA, 3);
      buildBunk(0.85, matPlateShen, matBlanketB, 7);

      /* 何工铺位：工具包（空管钳绑带）+ 遗照 */
      box(0.46, 0.22, 0.5, matRust, -3.72, 0.68, -2.05, 0, 0.12);
      box(0.44, 0.06, 0.46, matRust, -3.7, 0.8, -2.05, 0, 0.12, -0.12);
      cyl(0.11, 0.11, 0.04, 14, matDark, -3.74, 0.84, -2.05, 0, 0, Math.PI / 2);
      box(0.02, 0.12, 0.26, matDark, -3.47, 0.7, -2.0);
      box(0.02, 0.05, 0.08, matBrass, -3.45, 0.76, -2.0);
      /* 空绑带 */
      box(0.03, 0.03, 0.3, matCloth, -3.47, 0.72, -2.32);
      /* 遗照相框 */
      box(0.06, 0.36, 0.3, matDark, -3.52, 0.82, -1.28, 0, 0.1, -0.08);
      plane(0.24, 0.3, matPhoto, -3.48, 0.82, -1.28, 0, Math.PI / 2 + 0.1, 0);
      /* 小照片旁的手电 */
      cyl(0.03, 0.03, 0.2, 10, matSteel, -3.75, 0.62, -1.05, Math.PI / 2);

      /* 沈棠铺位：药箱（红十字）+ 镇静剂板 */
      box(0.36, 0.22, 0.44, matPaper, -3.68, 0.67, 0.95);
      box(0.02, 0.14, 0.05, matRedGlow, -3.49, 0.68, 0.95);
      box(0.02, 0.05, 0.14, matRedGlow, -3.49, 0.68, 0.95);
      box(0.3, 0.035, 0.36, matPaper, -3.7, 0.8, 0.95);
      box(0.03, 0.04, 0.1, matSteel, -3.53, 0.82, 0.87);
      box(0.03, 0.04, 0.1, matSteel, -3.53, 0.82, 1.03);
      /* 镇静剂铝箔板 */
      box(0.02, 0.14, 0.24, matSteel, -3.47, 0.64, 1.32, 0.3);
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 3; j++) {
          cyl(0.017, 0.017, 0.012, 10, matPaper, -3.455, 0.6 - i * 0.03, 1.25 + j * 0.06, 0, 0, Math.PI / 2);
        }
      }
      /* 毛毯叠 */
      box(0.5, 0.12, 0.42, matCloth, -3.9, 0.68, 1.52);
      box(0.46, 0.1, 0.38, matBlanketB, -3.9, 0.79, 1.52);

      const bunkLightA = new T.PointLight(0xffb165, 3.0, 4.2, 2);
      bunkLightA.position.set(-3.1, 1.5, -1.65);
      group.add(bunkLightA);
      const bunkLightB = new T.PointLight(0xffb878, 2.6, 4.0, 2);
      bunkLightB.position.set(-3.1, 1.35, 0.85);
      group.add(bunkLightB);

      /* ---------- 北墙：公告板 + 壁架 ---------- */

      box(2.14, 1.04, 0.07, matWood, -0.6, 1.55, -3.16);
      plane(1.98, 0.92, matBoard, -0.6, 1.55, -3.115);
      plane(2.0, 0.22, matBoardLabel, -0.6, 2.18, -3.16);
      /* 图钉和垂下的纸条 */
      box(0.03, 0.3, 0.015, matPaper, -1.25, 0.94, -3.1, 0, 0, 0.06);
      box(0.03, 0.24, 0.015, matPaper, 0.02, 0.99, -3.105, 0, 0, -0.04);
      /* 墙边小圆凳/脚凳靠墙 */
      box(0.56, 0.38, 0.36, matDark, -0.6, 0.19, -3.0);
      box(0.62, 0.05, 0.42, matWood, -0.6, 0.4, -3.0);

      /* 北墙右侧壁架 */
      box(1.5, 0.05, 0.28, matWood, 2.0, 1.78, -3.06);
      box(0.05, 0.22, 0.24, matDark, 1.32, 1.65, -3.07);
      box(0.05, 0.22, 0.24, matDark, 2.68, 1.65, -3.07);
      cyl(0.07, 0.07, 0.24, 12, matSteel, 1.6, 1.92, -3.06);
      cyl(0.06, 0.06, 0.28, 12, matRust, 1.82, 1.94, -3.06);
      box(0.32, 0.26, 0.2, matPaper, 2.16, 1.93, -3.06);
      cyl(0.08, 0.08, 0.14, 12, matAmberGlow, 2.46, 1.87, -3.06);
      cyl(0.065, 0.065, 0.22, 12, matCloth, 2.62, 1.91, -3.04);

      /* 北墙左侧挂衣钩与外套 */
      box(0.9, 0.06, 0.06, matWood, -3.05, 1.86, -3.14);
      for (let i = 0; i < 3; i++) {
        cyl(0.02, 0.02, 0.1, 8, matBrass, -3.38 + i * 0.32, 1.8, -3.08, Math.PI / 2);
      }
      box(0.44, 0.78, 0.14, matCloth, -3.38, 1.38, -3.06);
      box(0.38, 0.62, 0.13, matBlanketA, -3.06, 1.44, -3.06);
      box(0.5, 0.14, 0.1, matCloth, -3.38, 0.96, -3.02);

      /* ---------- 东墙：应急配电箱 / 净水器 / 储物柜 ---------- */

      /* 配电箱下方设备箱 */
      box(0.62, 0.42, 0.72, matDark, 4.06, 0.21, -2.55);
      box(0.66, 0.06, 0.76, matSteel, 4.03, 0.45, -2.55);
      box(0.44, 0.2, 0.34, matRust, 3.96, 0.58, -2.72, 0, 0.1);
      box(0.06, 0.04, 0.8, matHazard, 3.73, 0.34, -2.55);
      /* 配电箱箱体 */
      box(0.24, 0.66, 0.58, matDark, 4.28, 1.46, -2.55);
      plane(0.48, 0.56, matPower, 4.155, 1.46, -2.55, 0, -Math.PI / 2, 0);
      box(0.03, 0.06, 0.5, matSteel, 4.15, 1.8, -2.55);
      box(0.04, 0.04, 0.04, matRedGlow, 4.14, 1.88, -2.44);
      box(0.04, 0.04, 0.04, matGreenGlow, 4.14, 1.88, -2.66);
      /* 线管上顶 */
      cyl(0.035, 0.035, 1.1, 10, matSteel, 4.36, 2.25, -2.74);
      cyl(0.028, 0.028, 1.1, 8, matRust, 4.36, 2.25, -2.58);
      cyl(0.03, 0.03, 0.5, 8, matDark, 4.34, 1.55, -2.26, Math.PI / 2);
      const powerLight = new T.PointLight(0xff6a3c, 2.6, 3.6, 2);
      powerLight.position.set(3.9, 1.55, -2.55);
      group.add(powerLight);

      /* 净水器 */
      box(0.74, 1.42, 0.86, matDark, 3.98, 0.71, -1.05);
      box(0.78, 0.08, 0.9, matSteel, 3.96, 1.46, -1.05);
      plane(0.66, 0.78, matPurifier, 3.6, 0.86, -1.05, 0, -Math.PI / 2, 0);
      /* 顶部滤芯与储水罐 */
      [-1.32, -1.05, -0.78].forEach(function (z, i) {
        cyl(0.11, 0.11, 0.5, 14, i === 1 ? matGlass : matSteel, 4.02, 1.76, z);
        cyl(0.08, 0.08, 0.14, 10, matDark, 4.02, 2.05, z);
        box(0.03, 0.02, 0.14, i === 1 ? matCyanGlow : matGreenGlow, 3.9, 1.74, z, 0, 0, 0);
      });
      cyl(0.19, 0.19, 0.76, 18, matGlass, 3.92, 1.78, -1.58);
      cyl(0.155, 0.155, 0.56, 16, matWater, 3.92, 1.68, -1.58);
      cyl(0.06, 0.06, 0.14, 10, matSteel, 3.92, 2.19, -1.58);
      /* 水管沿墙 */
      cyl(0.035, 0.035, 1.35, 10, matSteel, 4.34, 2.3, -1.1);
      cyl(0.035, 0.035, 0.5, 10, matSteel, 4.14, 2.5, -1.1, 0, 0, Math.PI / 2);
      cyl(0.03, 0.03, 0.38, 10, matBrass, 3.58, 1.25, -0.88, Math.PI / 2);
      box(0.16, 0.03, 0.26, matSteel, 3.68, 1.06, -0.88);
      box(0.12, 0.05, 0.04, matCyanGlow, 3.59, 1.2, -0.88);
      /* 旁边的扳手和抹布 */
      box(0.05, 0.025, 0.36, matSteel, 3.5, 0.03, -0.42, 0, 0.22);
      box(0.11, 0.04, 0.05, matSteel, 3.45, 0.03, -0.26, 0, 0.22);
      box(0.28, 0.035, 0.22, matCloth, 3.62, 0.03, -0.46, 0, 0.12);
      box(0.22, 0.035, 0.18, matPaper, 3.55, 0.045, -0.46, 0, -0.18);
      const pureLight = new T.PointLight(0x62e0d0, 2.6, 4.0, 2);
      pureLight.position.set(3.35, 1.25, -1.05);
      group.add(pureLight);

      /* 阿贵的储物柜 */
      box(0.54, 1.95, 1.34, matSteel, 4.12, 0.975, 1.75);
      box(0.04, 1.98, 0.05, matDark, 3.86, 0.98, 1.1);
      box(0.04, 1.98, 0.05, matDark, 3.86, 0.98, 2.42);
      /* 左门关闭，右门半开 */
      box(0.035, 1.82, 0.6, matDark, 3.83, 0.97, 1.41);
      for (let i = 0; i < 4; i++) {
        box(0.02, 0.025, 0.4, matSteel, 3.81, 1.6 - i * 0.07, 1.41);
      }
      box(0.04, 0.16, 0.03, matBrass, 3.8, 1.0, 1.66);
      plane(0.44, 0.16, matAdGuiLabel, 3.8, 1.78, 1.41, 0, -Math.PI / 2);
      /* 半开的右门 */
      box(0.035, 1.82, 0.62, matDark, 3.55, 0.97, 2.15, 0, -0.85);
      box(0.04, 0.16, 0.03, matBrass, 3.5, 1.0, 1.94);
      /* 柜内私货：罐头与香烟 */
      box(0.1, 1.7, 0.58, matDark, 4.03, 0.95, 2.1);
      cyl(0.075, 0.075, 0.14, 12, matAmberGlow, 3.86, 0.56, 1.98);
      cyl(0.075, 0.075, 0.14, 12, matRust, 3.86, 0.56, 2.14);
      cyl(0.075, 0.075, 0.14, 12, matSteel, 3.86, 0.72, 2.05);
      box(0.16, 0.08, 0.24, matPaper, 3.86, 1.04, 2.06, 0, 0.1);
      box(0.16, 0.08, 0.24, matRust, 3.86, 1.14, 2.06, 0, -0.08);
      box(0.14, 0.06, 0.2, matPaper, 3.86, 1.32, 2.05, 0, 0.16);
      /* 柜顶纸箱 */
      box(0.5, 0.3, 0.5, matPaper, 4.1, 2.1, 1.5, 0, 0.08);
      box(0.42, 0.24, 0.42, matRust, 4.12, 2.37, 1.62, 0, -0.06);

      /* ---------- 南墙：出口门与角落 ---------- */

      box(1.24, 0.12, 0.14, matSteel, 0, 2.18, 3.14);
      box(0.12, 2.18, 0.14, matSteel, -0.62, 1.09, 3.14);
      box(0.12, 2.18, 0.14, matSteel, 0.62, 1.09, 3.14);
      box(1.02, 2.04, 0.08, matSteel, 0, 1.02, 3.16);
      box(0.04, 0.82, 0.06, matRust, -0.3, 1.0, 3.1);
      box(0.04, 0.82, 0.06, matRust, 0.3, 1.0, 3.1);
      box(0.26, 0.05, 0.05, matAmberGlow, 0, 2.3, 3.09);
      plane(0.66, 0.2, matSign, 0, 2.42, 3.06, 0, Math.PI);
      box(1.06, 0.03, 0.12, matHazard, 0, 0.015, 3.02);
      cyl(0.035, 0.035, 0.14, 10, matBrass, 0.36, 1.02, 3.08, Math.PI / 2);
      /* 门边衣帽钩与长靴 */
      box(0.72, 0.06, 0.06, matWood, -1.55, 1.75, 3.14);
      box(0.4, 0.76, 0.14, matBlanketA, -1.7, 1.36, 3.07);
      box(0.36, 0.7, 0.13, matCloth, -1.35, 1.4, 3.07);
      box(0.14, 0.34, 0.22, matDark, 1.0, 0.17, 2.98, 0, 0.1);
      box(0.14, 0.34, 0.22, matDark, 1.22, 0.17, 2.99, 0, -0.08);
      /* 南墙右侧叠放的塑料凳和箱子 */
      box(0.7, 0.5, 0.45, matCloth, 3.55, 0.25, 2.95);
      box(0.64, 0.42, 0.4, matDark, 3.52, 0.71, 2.96, 0, 0.06);
      box(0.5, 0.08, 0.38, matRust, 3.5, 0.96, 2.96, 0, -0.05);

      /* ---------- 中央餐桌与吊灯 ---------- */

      box(1.3, 0.06, 0.8, matWood, 1.65, 0.76, 1.45);
      box(1.16, 0.05, 0.66, matDark, 1.65, 0.7, 1.45);
      [[1.08, 1.1], [2.22, 1.1], [1.08, 1.8], [2.22, 1.8]].forEach(function (p) {
        box(0.06, 0.7, 0.06, matSteel, p[0], 0.35, p[1]);
      });
      /* 桌上物品：暖壶、杯子、纸牌、罐头、书 */
      cyl(0.075, 0.085, 0.34, 14, matRust, 1.35, 0.96, 1.28);
      cyl(0.05, 0.05, 0.08, 12, matBrass, 1.35, 1.17, 1.28);
      cyl(0.04, 0.04, 0.09, 12, matPaper, 1.55, 0.84, 1.2);
      cyl(0.04, 0.04, 0.09, 12, matPaper, 1.78, 0.84, 1.3);
      box(0.24, 0.02, 0.16, matPaper, 1.95, 0.8, 1.62, 0, 0.3);
      box(0.24, 0.02, 0.16, matPaper, 2.06, 0.815, 1.54, 0, -0.18);
      cyl(0.065, 0.065, 0.13, 12, matAmberGlow, 2.15, 0.86, 1.26);
      box(0.3, 0.06, 0.22, matBlanketA, 1.36, 0.82, 1.68, 0, 0.12);
      box(0.08, 0.03, 0.08, matDark, 1.55, 0.82, 1.45);
      /* 小凳 */
      cyl(0.17, 0.17, 0.05, 14, matWood, 1.35, 0.46, 0.94);
      cyl(0.045, 0.045, 0.44, 10, matSteel, 1.35, 0.22, 0.94);
      cyl(0.17, 0.17, 0.05, 14, matWood, 1.95, 0.46, 2.0);
      cyl(0.045, 0.045, 0.44, 10, matSteel, 1.95, 0.22, 2.0);
      /* 吊灯 */
      cyl(0.015, 0.015, 1.0, 8, matDark, 1.65, 2.5, 1.45);
      cyl(0.09, 0.34, 0.28, 16, matRust, 1.65, 1.98, 1.45);
      cyl(0.12, 0.12, 0.02, 14, matWarmGlow, 1.65, 1.86, 1.45);
      const pendantLight = new T.PointLight(0xffb56e, 6.2, 5.0, 2);
      pendantLight.position.set(1.65, 1.8, 1.45);
      group.add(pendantLight);

      /* ---------- 氛围小细节 ---------- */

      /* 门廊冷光 */
      const corridorLight = new T.PointLight(0xbfd9e6, 7, 7, 2);
      corridorLight.position.set(0, 2.5, 2.85);
      group.add(corridorLight);
      /* 角落红警指示灯 */
      box(0.12, 0.16, 0.08, matDark, -4.3, 2.42, 2.96);
      box(0.06, 0.06, 0.04, matRedGlow, -4.27, 2.42, 2.91);

      /* 晾衣绳（北侧上方） */
      cyl(0.012, 0.012, 3.4, 6, matCloth, -1.7, 2.48, -2.7, 0, 0, Math.PI / 2);
      box(0.34, 0.42, 0.02, matPaper, -2.45, 2.26, -2.7, 0.05);
      box(0.3, 0.36, 0.02, matCloth, -1.35, 2.3, -2.7, -0.03);
      box(0.28, 0.4, 0.02, matBlanketA, -0.45, 2.28, -2.7, 0.04);
      for (let i = 0; i < 3; i++) {
        box(0.025, 0.07, 0.025, matWood, -2.45 + i * 1.0, 2.49, -2.7);
      }
      /* 墙面小挂钟 */
      cyl(0.18, 0.18, 0.04, 20, matDark, 1.98, 2.28, -3.17, Math.PI / 2);
      cyl(0.15, 0.15, 0.02, 20, matPaper, 1.98, 2.28, -3.14, Math.PI / 2);
      box(0.012, 0.09, 0.012, matDark, 1.98, 2.31, -3.12, 0, 0, 0.1);
      box(0.012, 0.12, 0.012, matDark, 2.01, 2.28, -3.12, 0, 0, 1.35);

      return group;
    }
  });
})(window);
