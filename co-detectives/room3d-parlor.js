/* 合议侦探 · 客厅 3D 场景定义 */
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
    id: 'parlor',
    bounds: { minX: -5.0, maxX: 5.0, minZ: -4.0, maxZ: 4.0, height: 3.2 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 3.2, yaw: 0, pitch: -4 },
    fog: { color: 0x120d09, density: 0.02 },
    colliders: [
      { minX: -1.9, maxX: 1.6, minZ: -4.0, maxZ: -3.55 },
      { minX: 2.0, maxX: 3.0, minZ: -4.0, maxZ: -3.65 },
      { minX: -0.85, maxX: 0.85, minZ: -0.45, maxZ: 0.95 },
      { minX: 2.9, maxX: 4.0, minZ: 0.0, maxZ: 2.4 },
      { minX: 3.3, maxX: 4.0, minZ: -2.4, maxZ: -1.7 },
      { minX: 4.35, maxX: 5.0, minZ: -3.85, maxZ: -2.95 },
      { minX: -5.0, maxX: -4.25, minZ: -2.0, maxZ: 0.0 },
      { minX: -3.5, maxX: -2.3, minZ: 0.3, maxZ: 1.4 }
    ],
    anchors: {
      'parlor-cardtable': { x: 0.0, y: 1.08, z: 0.2 },
      'parlor-phone': { x: 3.55, y: 1.08, z: -2.05 },
      'parlor-clock': { x: 4.42, y: 1.65, z: -3.25 }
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
        const r = rng(301);
        g.fillStyle = '#2d2015';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) {
          g.fillStyle = 'rgba(0,0,0,.42)';
          g.fillRect(0, y + 29, w, 3);
          const off = (y / 32) % 2 ? 64 : 0;
          g.fillStyle = 'rgba(0,0,0,.3)';
          g.fillRect(off, y, 2, 30);
          g.fillRect((off + 128) % w, y, 2, 30);
        }
        for (let i = 0; i < 700; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(140,100,60,' + (r() * 0.12).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.2).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 2);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(5, 4);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(307);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#3c3224');
        gr.addColorStop(0.56, '#332a1e');
        gr.addColorStop(0.57, '#261a10');
        gr.addColorStop(1, '#170f08');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(186,148,94,.08)';
        g.lineWidth = 1.2;
        for (let x = 18; x < w; x += 34) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.56); g.stroke();
        }
        /* 壁纸菱格暗纹 */
        g.strokeStyle = 'rgba(210,176,120,.05)';
        g.lineWidth = 1;
        for (let x = -h; x < w; x += 48) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h * 0.6, h * 0.56); g.stroke();
          g.beginPath(); g.moveTo(x + h * 0.6, 0); g.lineTo(x, h * 0.56); g.stroke();
        }
        for (let i = 0; i < 200; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,230,190,.02)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 12, 1 + r() * 3);
        }
        const baseY = h * 0.57;
        g.fillStyle = '#25180e';
        g.fillRect(0, baseY, w, h - baseY);
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, baseY); g.lineTo(w, baseY); g.stroke();
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, baseY); g.lineTo(x, h); g.stroke();
        }
        for (let x = 18; x < w; x += 128) {
          g.strokeStyle = 'rgba(120,84,46,.32)';
          g.lineWidth = 2;
          g.strokeRect(x, baseY + 16, 96, h - baseY - 44);
        }
        g.fillStyle = 'rgba(10,6,4,.6)';
        g.fillRect(0, h - 16, w, 16);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(4, 1);

      const rugTex = canvasTex(512, 384, function (g, w, h) {
        const r = rng(311);
        g.fillStyle = '#5a2a22';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#c09a62';
        g.lineWidth = 10;
        g.strokeRect(10, 10, w - 20, h - 20);
        g.strokeStyle = '#2e1712';
        g.lineWidth = 5;
        g.strokeRect(26, 26, w - 52, h - 52);
        g.strokeStyle = 'rgba(214,182,126,.4)';
        g.lineWidth = 3;
        g.strokeRect(44, 44, w - 88, h - 88);
        g.save();
        g.translate(w / 2, h / 2);
        for (let i = 0; i < 8; i++) {
          g.rotate(Math.PI / 4);
          g.strokeStyle = 'rgba(220,190,136,.2)';
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(0, 0, 110, 46, 0, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = 'rgba(220,190,136,.25)';
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8;
          const rad = i % 2 ? 26 : 58;
          g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        g.closePath();
        g.fill();
        g.restore();
        for (let i = 0; i < 1200; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(240,214,170,.04)' : 'rgba(0,0,0,.16)';
          g.fillRect(r() * w, r() * h, 2 + r() * 5, 1 + r() * 2);
        }
      });

      const windowTex = canvasTex(256, 512, function (g, w, h) {
        const r = rng(313);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#091320');
        gr.addColorStop(0.55, '#122235');
        gr.addColorStop(1, '#162a2a');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(4,10,12,.88)';
        for (let i = 0; i < 12; i++) {
          g.beginPath();
          g.ellipse(r() * w, h * 0.42 + r() * h * 0.55, 36 + r() * 78, 60 + r() * 100, 0, 0, Math.PI * 2);
          g.fill();
        }
        const lamp = g.createRadialGradient(w * 0.68, h * 0.74, 2, w * 0.68, h * 0.74, 76);
        lamp.addColorStop(0, 'rgba(255,196,110,.5)');
        lamp.addColorStop(1, 'rgba(255,196,110,0)');
        g.fillStyle = lamp;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(175,214,238,.34)';
        g.lineWidth = 1.2;
        for (let i = 0; i < 210; i++) {
          const x = r() * w;
          const y = r() * h;
          const len = 10 + r() * 30;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - len * 0.2, y + len);
          g.stroke();
        }
        g.fillStyle = 'rgba(195,228,246,.36)';
        for (let i = 0; i < 60; i++) {
          g.beginPath();
          g.arc(r() * w, r() * h, 0.8 + r() * 1.4, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = '#1a1109';
        g.lineWidth = 11;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 6;
        g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        for (let y = h / 4; y < h; y += h / 4) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        }
      });

      const clockFaceTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#d9c79c';
        g.beginPath();
        g.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#5c4020';
        g.lineWidth = 10;
        g.stroke();
        g.fillStyle = '#2a1c0e';
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          g.save();
          g.translate(w / 2, h / 2);
          g.rotate(a);
          g.fillRect(-3, -108, 6, i % 3 === 0 ? 24 : 14);
          g.restore();
        }
        g.font = 'bold 22px serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#2a1c0e';
        const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6 - Math.PI / 2;
          g.fillText(nums[i], w / 2 + Math.cos(a) * 82, h / 2 + Math.sin(a) * 82);
        }
        /* 指针停在 7:30 —— 与客厅座钟记录一致 */
        g.strokeStyle = '#1c1208';
        g.lineCap = 'round';
        g.lineWidth = 10;
        const ha = (7.5 / 12) * Math.PI * 2 - Math.PI / 2;
        g.beginPath();
        g.moveTo(w / 2, h / 2);
        g.lineTo(w / 2 + Math.cos(ha) * 52, h / 2 + Math.sin(ha) * 52);
        g.stroke();
        g.lineWidth = 6;
        const ma = (30 / 60) * Math.PI * 2 - Math.PI / 2;
        g.beginPath();
        g.moveTo(w / 2, h / 2);
        g.lineTo(w / 2 + Math.cos(ma) * 86, h / 2 + Math.sin(ma) * 86);
        g.stroke();
        g.fillStyle = '#7a5a2c';
        g.beginPath(); g.arc(w / 2, h / 2, 9, 0, Math.PI * 2); g.fill();
      });

      const cardTableTex = canvasTex(512, 256, function (g, w, h) {
        /* 绿呢牌桌台面：散落纸牌、茶杯、记分纸 */
        g.fillStyle = '#1f3a2b';
        g.fillRect(0, 0, w, h);
        const r = rng(317);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2);
        }
        g.strokeStyle = 'rgba(214,188,136,.5)';
        g.lineWidth = 4;
        g.strokeRect(10, 10, w - 20, h - 20);
        function card(x, y, rot, suit, red) {
          g.save();
          g.translate(x, y);
          g.rotate(rot);
          g.fillStyle = '#ece2cc';
          g.fillRect(-22, -32, 44, 64);
          g.strokeStyle = 'rgba(0,0,0,.25)';
          g.lineWidth = 2;
          g.strokeRect(-22, -32, 44, 64);
          g.fillStyle = red ? '#a42626' : '#1d1d1d';
          g.font = 'bold 20px serif';
          g.textAlign = 'center';
          g.fillText(suit, 0, 6);
          g.restore();
        }
        card(100, 80, -0.3, '♥', true);
        card(150, 120, 0.18, '♠', false);
        card(210, 70, -0.12, '♦', true);
        card(260, 130, 0.45, '♣', false);
        card(330, 90, -0.5, 'K', false);
        card(400, 140, 0.22, 'A', true);
        card(130, 190, 2.6, '♣', false);
        card(370, 190, 1.8, '♥', true);
        /* 记分纸 */
        g.save();
        g.translate(300, 190);
        g.rotate(0.1);
        g.fillStyle = '#e9dfc4';
        g.fillRect(-42, -30, 84, 60);
        g.strokeStyle = 'rgba(0,0,0,.35)';
        g.lineWidth = 1.5;
        for (let y = -16; y <= 18; y += 12) {
          g.beginPath(); g.moveTo(-32, y); g.lineTo(32, y); g.stroke();
        }
        g.fillStyle = '#8a2a22';
        g.fillRect(-30, -26, 60, 6);
        g.restore();
        /* 茶杯茶渍 */
        g.fillStyle = 'rgba(0,0,0,.25)';
        g.beginPath(); g.arc(90, 150, 26, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#d8cbb0';
        g.beginPath(); g.arc(90, 150, 20, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#4a2a16';
        g.beginPath(); g.arc(90, 150, 14, 0, Math.PI * 2); g.fill();
      });

      const paintingTex = canvasTex(256, 192, function (g, w, h) {
        /* 雨夜油画：老宅与山 */
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#182433');
        gr.addColorStop(0.6, '#2a3038');
        gr.addColorStop(1, '#1a1e18');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#10161a';
        g.beginPath();
        g.moveTo(0, h - 30);
        g.lineTo(50, 110);
        g.lineTo(110, 140);
        g.lineTo(160, 96);
        g.lineTo(220, 130);
        g.lineTo(w, 100);
        g.lineTo(w, h - 30);
        g.closePath();
        g.fill();
        g.fillStyle = '#5a3a26';
        g.fillRect(104, 136, 52, 30);
        g.beginPath();
        g.moveTo(98, 136); g.lineTo(130, 116); g.lineTo(162, 136);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,196,112,.9)';
        g.fillRect(120, 144, 8, 10);
        g.fillRect(136, 144, 8, 10);
        g.strokeStyle = 'rgba(180,210,230,.28)';
        for (let i = 0; i < 60; i++) {
          g.beginPath();
          g.moveTo((i * 37) % w, (i * 23) % h);
          g.lineTo(((i * 37) % w) - 4, ((i * 23) % h) + 10);
          g.stroke();
        }
        g.strokeStyle = '#8a6a34';
        g.lineWidth = 8;
        g.strokeRect(4, 4, w - 8, h - 8);
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.14 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.04 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x18110b, roughness: 0.95 });
      const matRug = new T.MeshStandardMaterial({ map: rugTex, roughness: 0.96 });
      const matWood = new T.MeshStandardMaterial({ color: 0x3c2716, roughness: 0.6, metalness: 0.12 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x1f140b, roughness: 0.72, metalness: 0.12 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x5e3f26, roughness: 0.64 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb28b48, roughness: 0.38, metalness: 0.82 });
      const matLeather = new T.MeshStandardMaterial({ color: 0x4a2b1c, roughness: 0.78 });
      const matLeatherDark = new T.MeshStandardMaterial({ color: 0x2c1a11, roughness: 0.84 });
      const matWindow = new T.MeshBasicMaterial({ map: windowTex, toneMapped: false });
      const matCurtain = new T.MeshStandardMaterial({ color: 0x46331f, roughness: 0.96 });
      const matStone = new T.MeshStandardMaterial({ color: 0x5a5048, roughness: 0.92 });
      const matBrick = new T.MeshStandardMaterial({ color: 0x4a2a20, roughness: 0.92 });
      const matGreen = new T.MeshStandardMaterial({ map: cardTableTex, roughness: 0.94 });
      const matCardTable = new T.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.66 });
      const matLampGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matFire = new T.MeshBasicMaterial({ color: 0xff9a3c, toneMapped: false });
      const matClockFace = new T.MeshStandardMaterial({ map: clockFaceTex, roughness: 0.6, emissive: 0x3a2c16, emissiveIntensity: 0.4 });
      const matPainting = new T.MeshStandardMaterial({ map: paintingTex, roughness: 0.84 });
      const matPhone = new T.MeshStandardMaterial({ color: 0x14100c, roughness: 0.42, metalness: 0.5 });
      const matPlant = new T.MeshStandardMaterial({ color: 0x2e4430, roughness: 0.9 });
      const matPot = new T.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.88 });
      const matCushion = new T.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.94 });

      /* ---------- 房间外壳 ---------- */

      plane(10, 8, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(10, 8, matCeil, 0, 3.2, 0, Math.PI / 2);
      box(10.32, 3.2, 0.16, matWall, 0, 1.6, -4.08);
      box(10.32, 3.2, 0.16, matWall, 0, 1.6, 4.08);
      box(0.16, 3.2, 8.32, matWall, -5.08, 1.6, 0);
      box(0.16, 3.2, 8.32, matWall, 5.08, 1.6, 0);

      /* 踢脚线、腰线、顶角线 */
      box(9.9, 0.16, 0.08, matWoodDark, 0, 0.08, -3.96);
      box(9.9, 0.16, 0.08, matWoodDark, 0, 0.08, 3.96);
      box(0.08, 0.16, 7.8, matWoodDark, -4.96, 0.08, 0);
      box(0.08, 0.16, 7.8, matWoodDark, 4.96, 0.08, 0);
      box(9.9, 0.09, 0.08, matWoodDark, 0, 1.42, -3.96);
      box(9.9, 0.09, 0.08, matWoodDark, 0, 1.42, 3.96);
      box(9.9, 0.12, 0.12, matWoodDark, 0, 3.12, -3.9);
      box(9.9, 0.12, 0.12, matWoodDark, 0, 3.12, 3.9);
      box(0.12, 0.12, 7.8, matWoodDark, -4.9, 3.12, 0);
      box(0.12, 0.12, 7.8, matWoodDark, 4.9, 3.12, 0);

      /* 大地毯 */
      plane(5.4, 4.0, matRug, 0, 0.012, 0.5, -Math.PI / 2);

      /* ---------- 北墙：大窗与边柜、油画 ---------- */

      box(3.7, 2.3, 0.12, matWoodDark, -0.15, 1.66, -3.94);
      plane(3.36, 2.0, matWindow, -0.15, 1.66, -3.87);
      box(3.9, 0.1, 0.26, matWood, -0.15, 0.62, -3.86);
      box(3.8, 0.14, 0.14, matWoodDark, -0.15, 2.82, -3.9);
      /* 窗台花盆 */
      cyl(0.2, 0.24, 0.34, 14, matPot, -1.45, 0.84, -3.8);
      const winPlant = new T.Mesh(new T.SphereGeometry(0.34, 12, 10), matPlant);
      winPlant.position.set(-1.45, 1.24, -3.78);
      winPlant.scale.set(1.15, 0.95, 0.85);
      group.add(winPlant);
      cyl(0.09, 0.07, 0.2, 10, matPot, 0.6, 0.77, -3.78);
      const winPlant2 = new T.Mesh(new T.SphereGeometry(0.18, 10, 8), matPlant);
      winPlant2.position.set(0.6, 1.0, -3.78);
      group.add(winPlant2);
      /* 窗帘 */
      [-2.05, -1.75, 1.45, 1.75].forEach(function (x) {
        box(0.26, 2.5, 0.14, matCurtain, x, 1.72, -3.84);
      });
      const northWinLight = new T.PointLight(0x84b2d6, 4.2, 7.5, 2);
      northWinLight.position.set(-0.15, 1.7, -3.2);
      group.add(northWinLight);

      /* 北墙偏东边柜（餐边柜） */
      box(1.1, 0.86, 0.4, matWood, 2.5, 0.44, -3.78);
      box(1.18, 0.06, 0.46, matWoodLight, 2.5, 0.9, -3.76);
      box(0.46, 0.66, 0.04, matWoodLight, 2.24, 0.44, -3.57);
      box(0.46, 0.66, 0.04, matWoodLight, 2.76, 0.44, -3.57);
      cyl(0.025, 0.025, 0.05, 8, matBrass, 2.44, 0.48, -3.54, Math.PI / 2);
      cyl(0.025, 0.025, 0.05, 8, matBrass, 2.56, 0.48, -3.54, Math.PI / 2);
      /* 柜上酒瓶与杯 */
      cyl(0.045, 0.055, 0.3, 10, matPhone, 2.25, 1.08, -3.76);
      cyl(0.02, 0.03, 0.12, 8, matPhone, 2.25, 1.29, -3.76);
      cyl(0.045, 0.055, 0.26, 10, matPot, 2.65, 1.06, -3.78);
      cyl(0.04, 0.035, 0.1, 10, matLampGlow, 2.85, 0.98, -3.72);

      /* 北墙中间小油画 */
      box(0.72, 0.56, 0.05, matWoodDark, 1.78, 1.9, -3.96);
      plane(0.6, 0.44, matPainting, 1.78, 1.9, -3.92);

      /* ---------- 西墙：砖石壁炉与扶手椅 ---------- */

      box(0.6, 2.6, 2.0, matStone, -4.62, 1.3, -1.0);
      box(0.18, 1.1, 1.3, matBrick, -4.28, 0.55, -1.0);
      plane(1.04, 0.86, matFire, -4.18, 0.52, -1.0, 0, Math.PI / 2);
      box(0.32, 0.12, 1.7, matWoodDark, -4.18, 1.28, -1.0);
      box(0.5, 0.1, 2.1, matStone, -4.5, 2.56, -1.0);
      /* 壁炉架摆件 */
      cyl(0.09, 0.07, 0.26, 10, matBrass, -4.16, 1.47, -1.55);
      box(0.18, 0.24, 0.14, matWoodDark, -4.16, 2.18, -1.0);
      cyl(0.07, 0.07, 0.12, 10, matPot, -4.16, 1.4, -0.42);
      const fireLight = new T.PointLight(0xff8a3c, 5.2, 7.0, 2);
      fireLight.position.set(-3.7, 0.8, -1.0);
      group.add(fireLight);
      /* 壁炉旁柴筐 */
      cyl(0.24, 0.2, 0.36, 12, matPot, -4.3, 0.18, 0.25);
      cyl(0.05, 0.05, 0.5, 8, matWoodLight, -4.3, 0.42, 0.25, 0, 0, 0.5);
      cyl(0.05, 0.05, 0.48, 8, matWood, -4.28, 0.44, 0.2, 0.4, 0, -0.4);
      /* 壁炉上挂镜 */
      box(0.08, 1.05, 0.85, matBrass, -4.98, 2.05, -1.0);
      plane(0.72, 0.92, new T.MeshStandardMaterial({ color: 0x5c6a70, roughness: 0.2, metalness: 0.85 }), -4.92, 2.05, -1.0, 0, Math.PI / 2);

      /* 扶手椅（面向壁炉） */
      box(0.78, 0.44, 0.82, matLeather, -2.92, 0.36, 0.86);
      box(0.66, 0.14, 0.7, matCushion, -2.92, 0.62, 0.84);
      box(0.18, 0.86, 0.84, matLeatherDark, -2.46, 0.8, 0.86);
      box(0.8, 0.6, 0.18, matLeatherDark, -2.92, 0.66, 0.38);
      box(0.8, 0.6, 0.18, matLeatherDark, -2.92, 0.66, 1.34);
      /* 扶手椅旁小圆桌与热茶 */
      cyl(0.26, 0.28, 0.04, 16, matWoodLight, -2.15, 0.58, 0.65);
      cyl(0.035, 0.045, 0.56, 10, matWoodDark, -2.15, 0.3, 0.65);
      cyl(0.18, 0.2, 0.04, 14, matWoodDark, -2.15, 0.03, 0.65);
      cyl(0.06, 0.05, 0.09, 10, matLampGlow, -2.12, 0.65, 0.62);
      cyl(0.045, 0.04, 0.02, 10, matPot, -2.12, 0.605, 0.62);

      /* ---------- 中央牌桌（主热点） ---------- */

      const tableX = 0;
      const tableZ = 0.25;
      cyl(0.88, 0.92, 0.1, 28, matCardTable, tableX, 0.78, tableZ);
      cyl(0.84, 0.84, 0.03, 28, matGreen, tableX, 0.845, tableZ);
      /* 台面边缘软包 */
      const rim = new T.Mesh(new T.TorusGeometry(0.88, 0.05, 8, 32), matLeatherDark);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(tableX, 0.8, tableZ);
      group.add(rim);
      cyl(0.16, 0.22, 0.68, 14, matWoodDark, tableX, 0.38, tableZ);
      cyl(0.48, 0.56, 0.1, 22, matWoodDark, tableX, 0.05, tableZ);
      /* 桌边两把椅子（左右） */
      [[-1.42, 0.25, Math.PI / 2], [1.42, 0.25, -Math.PI / 2]].forEach(function (c) {
        const cx = c[0];
        const cz = c[1];
        const ry = c[2];
        box(0.5, 0.08, 0.5, matWood, cx, 0.48, cz, 0, ry, 0);
        box(0.48, 0.1, 0.48, matCushion, cx, 0.56, cz, 0, ry, 0);
        const backX = cx + Math.cos(ry) * -0.24;
        const backZ = cz + Math.sin(ry) * 0.0;
        box(0.08, 0.66, 0.48, matWood, backX, 0.82, backZ, 0, 0, 0);
        box(0.06, 0.4, 0.4, matCushion, backX + Math.cos(ry) * 0.03, 0.88, backZ);
        [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(function (l) {
          box(0.05, 0.48, 0.05, matWoodDark, cx + l[0], 0.24, cz + l[1]);
        });
      });
      /* 牌桌吊灯：绿色灯罩，暖光 */
      cyl(0.02, 0.02, 0.65, 8, matBrass, tableX, 2.94, tableZ);
      cyl(0.3, 0.5, 0.24, 18, new T.MeshStandardMaterial({ color: 0x1e4a34, roughness: 0.7 }), tableX, 2.52, tableZ);
      cyl(0.25, 0.25, 0.03, 18, matLampGlow, tableX, 2.4, tableZ);
      const tableLight = new T.PointLight(0xffd59a, 4.4, 6.5, 2);
      tableLight.position.set(tableX, 2.3, tableZ);
      group.add(tableLight);

      /* ---------- 东侧：皮沙发、茶几、电话边桌、座钟 ---------- */

      /* 长沙发（靠东墙，面向西） */
      box(0.9, 0.44, 2.2, matLeather, 3.42, 0.36, 1.2);
      box(0.78, 0.16, 2.0, matCushion, 3.38, 0.62, 1.2);
      box(0.24, 0.96, 2.24, matLeatherDark, 3.88, 0.82, 1.2);
      box(0.9, 0.64, 0.2, matLeatherDark, 3.42, 0.66, 0.16);
      box(0.9, 0.64, 0.2, matLeatherDark, 3.42, 0.66, 2.24);
      /* 沙发抱枕 */
      box(0.34, 0.34, 0.12, matCushion, 3.62, 0.84, 0.72, 0, 0, 0.2);
      box(0.34, 0.34, 0.12, matCushion, 3.62, 0.84, 1.68, 0, 0, -0.15);
      /* 沙发前茶几 */
      box(0.7, 0.08, 1.2, matWoodLight, 2.2, 0.48, 1.2);
      box(0.08, 0.44, 0.08, matWoodDark, 1.92, 0.24, 0.68);
      box(0.08, 0.44, 0.08, matWoodDark, 2.48, 0.24, 0.68);
      box(0.08, 0.44, 0.08, matWoodDark, 1.92, 0.24, 1.72);
      box(0.08, 0.44, 0.08, matWoodDark, 2.48, 0.24, 1.72);
      box(0.26, 0.06, 0.4, matPainting, 2.2, 0.55, 1.0, 0, 0.2, 0);
      cyl(0.05, 0.045, 0.1, 10, matLampGlow, 2.18, 0.57, 1.5);

      /* 电话边桌（东墙，电话热点） */
      const phoneX = 3.62;
      const phoneZ = -2.05;
      box(0.66, 0.8, 0.66, matWood, phoneX, 0.4, phoneZ);
      box(0.72, 0.06, 0.72, matWoodLight, phoneX, 0.83, phoneZ);
      box(0.5, 0.5, 0.04, matWoodLight, phoneX, 0.42, phoneZ + 0.34);
      cyl(0.025, 0.025, 0.05, 8, matBrass, phoneX, 0.46, phoneZ + 0.37, Math.PI / 2);
      /* 老式电话：底座 + 听筒 + 拨号盘 */
      box(0.3, 0.12, 0.26, matPhone, phoneX - 0.04, 0.92, phoneZ, 0, 0.25, 0);
      cyl(0.035, 0.045, 0.34, 10, matPhone, phoneX - 0.04, 1.06, phoneZ, 0, 0.25, Math.PI / 2);
      cyl(0.06, 0.06, 0.05, 12, matPhone, phoneX - 0.15, 1.08, phoneZ + 0.03, 0, 0, Math.PI / 2);
      cyl(0.06, 0.06, 0.05, 12, matPhone, phoneX + 0.07, 1.06, phoneZ - 0.03, 0, 0, Math.PI / 2);
      cyl(0.09, 0.09, 0.02, 14, matBrass, phoneX - 0.04, 0.99, phoneZ + 0.01, Math.PI / 2, 0.25, 0);
      /* 电话线 */
      cyl(0.008, 0.008, 0.34, 5, matPhone, phoneX - 0.18, 0.86, phoneZ + 0.16, 0.5, 0.4, 0.3);
      /* 边桌旁落地灯 */
      cyl(0.03, 0.05, 1.5, 10, matBrass, 3.9, 0.75, -1.28);
      cyl(0.3, 0.2, 0.3, 16, matCurtain, 3.9, 1.62, -1.28);
      cyl(0.16, 0.2, 0.2, 14, matLampGlow, 3.9, 1.56, -1.28);
      const phoneLamp = new T.PointLight(0xffc27a, 3.2, 5.2, 2);
      phoneLamp.position.set(3.72, 1.6, -1.35);
      group.add(phoneLamp);

      /* 落地座钟（东北角） */
      const clockX = 4.6;
      const clockZ = -3.38;
      box(0.66, 0.42, 0.5, matWoodDark, clockX, 0.21, clockZ);
      box(0.56, 1.5, 0.42, matWood, clockX, 1.17, clockZ);
      box(0.66, 0.96, 0.48, matWoodDark, clockX, 2.3, clockZ);
      cyl(0.31, 0.31, 0.04, 20, matBrass, clockX - 0.32, 2.3, clockZ, 0, 0, Math.PI / 2);
      plane(0.54, 0.54, matClockFace, clockX - 0.345, 2.3, clockZ, 0, -Math.PI / 2);
      /* 钟顶雕花 */
      box(0.7, 0.1, 0.52, matWoodDark, clockX, 2.86, clockZ);
      cyl(0.08, 0.1, 0.18, 10, matBrass, clockX, 2.98, clockZ);
      /* 钟摆玻璃窗 */
      box(0.04, 1.06, 0.34, matWoodDark, clockX - 0.29, 1.22, clockZ);
      const pendulum = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.62, 6), matBrass);
      pendulum.position.set(clockX - 0.31, 1.16, clockZ);
      pendulum.rotation.z = 0.16;
      group.add(pendulum);
      const bob = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.03, 14), matBrass);
      bob.position.set(clockX - 0.31, 0.86, clockZ + 0.05);
      bob.rotation.z = Math.PI / 2;
      group.add(bob);
      const clockLight = new T.PointLight(0xffc886, 2.2, 4.2, 2);
      clockLight.position.set(4.0, 2.2, -3.0);
      group.add(clockLight);

      /* ---------- 南墙：装饰画、边桌、门（出生点身后） ---------- */

      box(1.0, 2.3, 0.14, matWoodDark, -2.9, 1.15, 3.94);
      box(0.84, 2.1, 0.07, matWood, -2.9, 1.06, 3.88);
      box(0.5, 0.86, 0.05, matWoodLight, -2.9, 1.52, 3.85);
      box(0.5, 0.72, 0.05, matWoodLight, -2.9, 0.58, 3.85);
      cyl(0.045, 0.045, 0.06, 12, matBrass, -2.56, 1.04, 3.82, Math.PI / 2);
      box(1.5, 0.86, 0.4, matWood, 2.4, 0.44, 3.76);
      box(1.58, 0.07, 0.46, matWoodLight, 2.4, 0.9, 3.74);
      box(0.66, 0.64, 0.04, matWoodLight, 2.08, 0.44, 3.55);
      box(0.66, 0.64, 0.04, matWoodLight, 2.74, 0.44, 3.55);
      cyl(0.025, 0.025, 0.05, 8, matBrass, 2.34, 0.48, 3.52, Math.PI / 2);
      cyl(0.025, 0.025, 0.05, 8, matBrass, 2.46, 0.48, 3.52, Math.PI / 2);
      /* 柜上花瓶 */
      cyl(0.12, 0.09, 0.34, 12, matPot, 2.4, 1.1, 3.74);
      const vaseFlowers = new T.Mesh(new T.SphereGeometry(0.26, 12, 10), matPlant);
      vaseFlowers.position.set(2.4, 1.46, 3.72);
      vaseFlowers.scale.set(1.15, 0.85, 0.9);
      group.add(vaseFlowers);
      /* 南墙油画两幅 */
      [0.2, 1.1].forEach(function (x, i) {
        box(0.82, 0.62, 0.05, matWoodDark, x, 1.86 + i * 0.02, 3.94);
        plane(0.7, 0.5, matPainting, x, 1.86 + i * 0.02, 3.9, 0, Math.PI);
      });

      /* ---------- 顶部吊灯与整体氛围 ---------- */

      group.add(new T.HemisphereLight(0x8f8370, 0x0e0a07, 0.36));
      [[-2.6, -0.4, 2.72], [2.8, 2.4, 2.72]].forEach(function (p) {
        cyl(0.015, 0.015, 0.42, 6, matWoodDark, p[0], 3.0, p[1]);
        cyl(0.2, 0.3, 0.18, 14, matBrass, p[0], 2.8, p[1]);
        cyl(0.12, 0.17, 0.14, 12, matLampGlow, p[0], 2.71, p[1]);
        const l = new T.PointLight(0xffcc92, 3.0, 5.6, 2);
        l.position.set(p[0], 2.66, p[1]);
        group.add(l);
      });
      /* 天花板石膏线 */
      box(7.6, 0.08, 0.12, matWoodDark, 0, 3.14, 0);
      box(0.12, 0.08, 5.8, matWoodDark, 0, 3.14, 0);

      return group;
    }
  });
})(window);
