/* 合议侦探 · 听风庄万剑厅 3D 场景定义 */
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
    id: 'hall',
    bounds: { minX: -4.6, maxX: 4.6, minZ: -3.8, maxZ: 3.6, height: 3.4 },
    eyeHeight: 1.6,
    spawn: { x: 0.4, z: 2.4, yaw: 0, pitch: -2 },
    fog: { color: 0x201813, density: 0.011 },
    colliders: [
      { minX: -1.0, maxX: 1.2, minZ: -2.05, maxZ: -1.05 },
      { minX: -2.55, maxX: -1.45, minZ: -1.9, maxZ: -1.1 },
      { minX: 3.4, maxX: 4.6, minZ: 0.05, maxZ: 1.05 },
      { minX: 2.25, maxX: 3.55, minZ: -3.8, maxZ: -3.55 }
    ],
    anchors: {
      'hall-scroll': { x: -2.0, y: 1.08, z: -1.02 },
      'hall-altar': { x: 0.0, y: 1.12, z: -0.98 },
      'hall-compartment': { x: 0.72, y: 1.02, z: -0.98 },
      'hall-missing': { x: 3.78, y: 1.02, z: 0.55 },
      'hall-ledger': { x: -3.5, y: 0.95, z: 0.9 },
      'hall-guard-post': { x: 3.0, y: 1.0, z: 1.35 },
      'hall-to-gate': { x: -1.4, y: 1.42, z: 3.42 },
      'hall-to-library': { x: 2.9, y: 1.42, z: -3.45 }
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

      /* 深色木地板 */
      const floorTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(401);
        g.fillStyle = '#3d2b1c';
        g.fillRect(0, 0, w, h);
        const plankH = 64;
        for (let y = 0; y < h; y += plankH) {
          const tone = 0.86 + r() * 0.26;
          g.fillStyle = 'rgb(' + Math.round(58 * tone) + ',' + Math.round(40 * tone) + ',' + Math.round(26 * tone) + ')';
          g.fillRect(0, y, w, plankH - 2);
          g.fillStyle = 'rgba(10,6,4,.6)';
          g.fillRect(0, y + plankH - 2, w, 2);
          const off = (r() * 160) | 0;
          g.fillRect(off, y, 2, plankH - 2);
          g.fillRect((off + 256) % w, y, 2, plankH - 2);
          for (let i = 0; i < 10; i++) {
            g.strokeStyle = 'rgba(' + (r() > 0.5 ? '96,66,40' : '16,10,6') + ',' + (0.05 + r() * 0.1).toFixed(3) + ')';
            g.lineWidth = 1;
            const gy = y + 5 + r() * (plankH - 12);
            g.beginPath();
            g.moveTo(r() * w, gy);
            g.bezierCurveTo(r() * w, gy + r() * 4 - 2, r() * w, gy + r() * 4 - 2, r() * w, gy);
            g.stroke();
          }
        }
        for (let i = 0; i < 5; i++) {
          const gr = g.createRadialGradient(r() * w, r() * h, 8, r() * w, r() * h, 130);
          gr.addColorStop(0, 'rgba(8,5,3,.32)');
          gr.addColorStop(1, 'rgba(8,5,3,0)');
          g.fillStyle = gr;
          g.fillRect(0, 0, w, h);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(4.5, 4);

      /* 厅堂墙面：暗红灰泥 + 木护墙 */
      const wallTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(409);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#3a2a24');
        gr.addColorStop(0.5, '#33231d');
        gr.addColorStop(0.51, '#2a1a12');
        gr.addColorStop(1, '#170e09');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 墙面暗金云纹 */
        g.strokeStyle = 'rgba(190,150,90,.08)';
        g.lineWidth = 2;
        for (let x = 40; x < w; x += 90) {
          g.beginPath();
          g.arc(x, 110, 26, 0.3, Math.PI * 1.6);
          g.stroke();
          g.beginPath();
          g.arc(x + 24, 200, 18, 0.3, Math.PI * 1.6);
          g.stroke();
        }
        for (let i = 0; i < 180; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,225,190,.025)' : 'rgba(0,0,0,.1)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        const baseY = h * 0.51;
        g.fillStyle = '#3a271b';
        g.fillRect(0, baseY, w, h - baseY);
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, baseY); g.lineTo(w, baseY); g.stroke();
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, baseY); g.lineTo(x, h); g.stroke();
        }
        for (let x = 12; x < w; x += 128) {
          g.strokeStyle = 'rgba(130,90,50,.36)';
          g.lineWidth = 2;
          g.strokeRect(x, baseY + 18, 104, h - baseY - 46);
          g.strokeStyle = 'rgba(0,0,0,.35)';
          g.strokeRect(x + 4, baseY + 22, 96, h - baseY - 54);
        }
        g.fillStyle = 'rgba(10,6,4,.6)';
        g.fillRect(0, h - 22, w, 22);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(3, 1);

      /* 剑幡 */
      function bannerTex(ch, seed) {
        return canvasTex(192, 512, function (g, w, h) {
          const r = rng(seed);
          g.fillStyle = '#5e1c15';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#1e130d';
          g.fillRect(0, 0, w, 34);
          g.fillRect(0, h - 34, w, 34);
          g.fillStyle = '#b08a48';
          g.fillRect(0, 34, w, 6);
          g.fillRect(0, h - 40, w, 6);
          for (let i = 0; i < 24; i++) {
            g.fillStyle = 'rgba(180,140,80,.07)';
            g.beginPath();
            g.ellipse(r() * w, 44 + r() * (h - 88), 14, 28, r(), 0, Math.PI * 2);
            g.fill();
          }
          /* 剑纹 */
          g.strokeStyle = 'rgba(214,178,110,.45)';
          g.lineWidth = 4;
          g.beginPath(); g.moveTo(w / 2, 88); g.lineTo(w / 2, 248); g.stroke();
          g.beginPath(); g.moveTo(w / 2 - 16, 248); g.lineTo(w / 2 + 16, 248); g.stroke();
          g.beginPath();
          g.moveTo(w / 2, 88); g.lineTo(w / 2 - 8, 110);
          g.moveTo(w / 2, 88); g.lineTo(w / 2 + 8, 110);
          g.stroke();
          /* 金环比字 */
          g.fillStyle = 'rgba(40,12,8,.72)';
          g.beginPath(); g.arc(w / 2, 350, 62, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#c09a52';
          g.lineWidth = 5;
          g.beginPath(); g.arc(w / 2, 350, 62, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#e4c070';
          g.font = 'bold 88px serif';
          g.textAlign = 'center';
          g.fillText(ch, w / 2, 382);
          g.textAlign = 'left';
          /* 流苏 */
          g.strokeStyle = 'rgba(200,160,90,.7)';
          g.lineWidth = 3;
          for (let i = -5; i <= 5; i++) {
            g.beginPath();
            g.moveTo(w / 2 + i * 6, h - 30);
            g.lineTo(w / 2 + i * 8, h - 4);
            g.stroke();
          }
          for (let i = 0; i < 120; i++) {
            g.fillStyle = r() > 0.5 ? 'rgba(255,220,180,.03)' : 'rgba(0,0,0,.12)';
            g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 10);
          }
        });
      }
      const bannerTexList = [
        bannerTex('起', 421),
        bannerTex('承', 423),
        bannerTex('转', 427),
        bannerTex('合', 429)
      ];

      /* 供桌红锦 */
      const clothTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(431);
        g.fillStyle = '#6a1c15';
        g.fillRect(0, 0, w, h);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, 'rgba(255,190,120,.12)');
        gr.addColorStop(0.5, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,.26)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 金边云纹 */
        g.strokeStyle = 'rgba(210,168,92,.78)';
        g.lineWidth = 5;
        g.strokeRect(10, 10, w - 20, h - 20);
        g.lineWidth = 2;
        g.strokeRect(20, 20, w - 40, h - 40);
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.arc(50 + i * 30, 200, 12, 0.2, Math.PI * 1.5);
          g.stroke();
        }
        g.fillStyle = 'rgba(214,176,100,.7)';
        g.font = 'bold 58px serif';
        g.textAlign = 'center';
        g.fillText('剑', w / 2, h / 2 + 20);
        g.textAlign = 'left';
        for (let i = 0; i < 90; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,210,170,.03)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * w, r() * h, 3 + r() * 8, 2 + r() * 5);
        }
      });

      /* 匾额 */
      const plaqueTex = canvasTex(320, 128, function (g, w, h) {
        g.fillStyle = '#2a211a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#b08a46';
        g.lineWidth = 8;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.strokeStyle = 'rgba(220,180,100,.32)';
        g.lineWidth = 2;
        g.strokeRect(18, 18, w - 36, h - 36);
        g.fillStyle = '#dcb468';
        g.font = 'bold 62px serif';
        g.textAlign = 'center';
        g.fillText('万剑厅', w / 2, h / 2 + 22);
        g.textAlign = 'left';
      });

      /* 剑谱残卷 */
      const scrollTex = canvasTex(320, 240, function (g, w, h) {
        const r = rng(433);
        g.fillStyle = '#d6c39a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(120,90,60,.28)';
        for (let y = 28; y < h - 16; y += 22) g.fillRect(18, y, w - 36, 1);
        g.strokeStyle = 'rgba(50,34,20,.7)';
        g.lineWidth = 2;
        const cols = ['起三式', '承九式', '转七式', '合五式'];
        g.font = 'bold 26px serif';
        g.fillStyle = 'rgba(42,28,16,.88)';
        cols.forEach(function (s, i) {
          g.fillText(s, w - 56 - i * 72, 78);
        });
        g.font = '16px serif';
        g.fillStyle = 'rgba(120,36,26,.85)';
        g.fillText('四诀之数，亦是书阁门数。', 36, 180);
        /* 残破边与污渍 */
        const tear = g.createLinearGradient(w - 50, 0, w, 0);
        tear.addColorStop(0, 'rgba(60,42,24,0)');
        tear.addColorStop(1, 'rgba(60,42,24,.55)');
        g.fillStyle = tear;
        g.fillRect(w - 50, 0, 50, h);
        for (let i = 0; i < 60; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(90,64,36,.1)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 2 + r() * 6);
        }
      });

      /* 门扇 */
      function doorTex(seed) {
        return canvasTex(256, 384, function (g, w, h) {
          const r = rng(seed);
          g.fillStyle = '#54211a';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#1c0c08';
          g.lineWidth = 6;
          g.strokeRect(6, 6, w - 12, h - 12);
          const panels = [[22, 24, 92, 150], [142, 24, 92, 150], [22, 196, 92, 162], [142, 196, 92, 162]];
          panels.forEach(function (p) {
            g.fillStyle = '#63271d';
            g.fillRect(p[0], p[1], p[2], p[3]);
            g.strokeStyle = '#1a0b07';
            g.lineWidth = 4;
            g.strokeRect(p[0], p[1], p[2], p[3]);
            g.strokeStyle = 'rgba(190,150,80,.28)';
            g.lineWidth = 1.5;
            g.strokeRect(p[0] + 6, p[1] + 6, p[2] - 12, p[3] - 12);
          });
          g.fillStyle = '#b08a46';
          g.beginPath(); g.arc(w - 42, h * 0.5, 13, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#2a1a10';
          g.beginPath(); g.arc(w - 42, h * 0.5, 5, 0, Math.PI * 2); g.fill();
          for (let i = 0; i < 120; i++) {
            g.fillStyle = r() > 0.5 ? 'rgba(255,190,140,.03)' : 'rgba(0,0,0,.14)';
            g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 12);
          }
        });
      }
      const doorTexA = doorTex(437);
      const doorTexB = doorTex(439);

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0.08 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.95 });
      const matWood = new T.MeshStandardMaterial({ color: 0x54371f, roughness: 0.64, metalness: 0.1 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x332318, roughness: 0.74 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x74512f, roughness: 0.66 });
      const matRed = new T.MeshStandardMaterial({ color: 0x6a2118, roughness: 0.62, metalness: 0.08 });
      const matRedDark = new T.MeshStandardMaterial({ color: 0x512019, roughness: 0.72 });
      const matGold = new T.MeshStandardMaterial({ color: 0xb28c4a, roughness: 0.38, metalness: 0.84 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.36, metalness: 0.8 });
      const matStone = new T.MeshStandardMaterial({ color: 0x5c615e, roughness: 0.86 });
      const matCloth = new T.MeshStandardMaterial({ color: 0x6a1c15, roughness: 0.92 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd8c9a6, roughness: 0.92 });
      const matPlaque = new T.MeshStandardMaterial({ map: plaqueTex, roughness: 0.55, metalness: 0.2 });
      const matClothMap = new T.MeshStandardMaterial({ map: clothTex, roughness: 0.9 });
      const matScroll = new T.MeshStandardMaterial({ map: scrollTex, roughness: 0.92 });
      const matDoorA = new T.MeshStandardMaterial({ map: doorTexA, roughness: 0.62 });
      const matDoorB = new T.MeshStandardMaterial({ map: doorTexB, roughness: 0.62 });
      const matBanners = bannerTexList.map(function (t) {
        return new T.MeshStandardMaterial({ map: t, roughness: 0.92, side: T.DoubleSide });
      });
      const matGlow = new T.MeshBasicMaterial({ color: 0xffcf8a, toneMapped: false });
      const matFlame = new T.MeshBasicMaterial({ color: 0xffb45a, toneMapped: false });
      const matLacquer = new T.MeshStandardMaterial({ color: 0x1a0f0a, roughness: 0.28, metalness: 0.32 });

      /* ---------- 房间外壳 ---------- */

      plane(9.2, 7.4, matFloor, 0, 0, -0.1, -Math.PI / 2);
      plane(9.2, 7.4, matCeil, 0, 3.4, -0.1, Math.PI / 2);
      box(9.36, 3.4, 0.16, matWall, 0, 1.7, -3.88);
      box(9.36, 3.4, 0.16, matWall, 0, 1.7, 3.68);
      box(0.16, 3.4, 7.56, matWall, -4.68, 1.7, -0.1);
      box(0.16, 3.4, 7.56, matWall, 4.68, 1.7, -0.1);

      box(9.0, 0.09, 0.08, matWoodDark, 0, 1.62, -3.78);
      box(9.0, 0.09, 0.08, matWoodDark, 0, 1.62, 3.58);
      box(0.08, 0.09, 7.36, matWoodDark, -4.58, 1.62, -0.1);
      box(0.08, 0.09, 7.36, matWoodDark, 4.58, 1.62, -0.1);
      box(9.0, 0.16, 0.07, matWoodDark, 0, 0.08, -3.78);
      box(9.0, 0.16, 0.07, matWoodDark, 0, 0.08, 3.58);

      /* 顶棚梁与朱柱 */
      [-2.5, -0.7, 1.1, 2.7].forEach(function (z) {
        box(9.1, 0.16, 0.2, matWoodDark, 0, 3.32, z);
      });
      box(0.26, 3.38, 0.26, matRedDark, -4.42, 1.69, -3.62);
      box(0.26, 3.38, 0.26, matRedDark, 4.42, 1.69, -3.62);
      box(0.26, 3.38, 0.26, matRedDark, -4.42, 1.69, 3.42);
      box(0.26, 3.38, 0.26, matRedDark, 4.42, 1.69, 3.42);

      /* ---------- 四壁剑幡 ---------- */

      function bannerAt(x, z, ry, idx, upper) {
        plane(0.72, 1.92, matBanners[idx], x, upper ? 2.28 : 2.28, z, 0, ry);
        cyl(0.03, 0.03, 0.92, 8, matGold, x, 3.26, z, 0, ry, Math.PI / 2);
      }
      /* 西墙四面（起承转合） */
      [-2.55, -0.95, 0.65, 2.25].forEach(function (z, i) {
        bannerAt(-4.56, z, Math.PI / 2, i, true);
      });
      /* 东墙两面（避让兵器匣台） */
      bannerAt(4.56, -2.4, -Math.PI / 2, 2, true);
      bannerAt(4.56, -1.2, -Math.PI / 2, 3, true);
      /* 北墙两幡 */
      bannerAt(-3.35, -3.74, 0, 0, true);
      bannerAt(1.85, -3.74, 0, 1, true);
      /* 南墙一幡 */
      bannerAt(2.85, 3.56, Math.PI, 1, true);

      /* ---------- 北侧：供桌、剑谱小几 ---------- */

      /* 供桌 */
      const altarX = 0.1;
      box(2.2, 0.08, 0.95, matWoodLight, altarX, 1.02, -1.55);
      box(2.0, 0.72, 0.78, matWoodDark, altarX, 0.62, -1.55);
      box(0.1, 0.98, 0.86, matWood, altarX - 0.98, 0.49, -1.55);
      box(0.1, 0.98, 0.86, matWood, altarX + 0.98, 0.49, -1.55);
      plane(1.86, 0.74, matClothMap, altarX, 0.66, -1.14, 0, 0);
      box(2.3, 0.06, 1.02, matRedDark, altarX, 1.07, -1.55);
      /* 供桌暗格挡板（桌底前沿） */
      box(0.82, 0.2, 0.05, matWood, 0.72, 0.36, -1.12);
      box(0.6, 0.16, 0.04, matWoodDark, 0.72, 0.36, -1.09);
      /* 香炉与残香 */
      cyl(0.18, 0.22, 0.14, 14, matGold, 0.0, 1.4, -1.55);
      cyl(0.14, 0.18, 0.18, 14, matLacquer, 0.0, 1.54, -1.55);
      cyl(0.02, 0.02, 0.34, 6, matRedDark, -0.05, 1.78, -1.55, 0, 0, 0.16);
      cyl(0.02, 0.02, 0.3, 6, matRedDark, 0.06, 1.76, -1.55, 0, 0, -0.2);
      /* 烛台 */
      [-0.72, 0.72].forEach(function (cx) {
        cyl(0.08, 0.12, 0.08, 10, matGold, cx, 1.14, -1.62);
        cyl(0.025, 0.03, 0.36, 8, matGold, cx, 1.34, -1.62);
        cyl(0.05, 0.06, 0.08, 10, matRed, cx, 1.58, -1.62);
        cyl(0.025, 0.025, 0.1, 8, matFlame, cx, 1.68, -1.62);
      });
      /* 供桌上方匾额 */
      box(1.86, 0.66, 0.1, matWoodDark, 0.1, 3.0, -3.76);
      plane(1.66, 0.54, matPlaque, 0.1, 3.0, -3.7);

      /* 剑谱小几 */
      box(1.0, 0.07, 0.78, matWoodLight, -2.0, 0.9, -1.5);
      box(0.9, 0.76, 0.68, matWood, -2.0, 0.46, -1.5);
      box(0.86, 0.08, 0.06, matWoodDark, -2.0, 0.86, -1.13);
      plane(0.56, 0.42, matScroll, -2.0, 0.955, -1.42, -Math.PI / 2, 0, 0.12);
      cyl(0.035, 0.035, 0.52, 8, matWoodDark, -2.28, 0.95, -1.62, 0, 0, Math.PI / 2);
      box(0.24, 0.02, 0.16, matPaper, -1.72, 0.94, -1.66, 0, 0.3);

      /* ---------- 东侧：空剑匣 ---------- */

      box(0.96, 0.76, 0.72, matWoodDark, 3.98, 0.38, 0.55);
      box(1.06, 0.08, 0.82, matWoodLight, 3.98, 0.8, 0.55);
      plane(0.94, 0.7, matClothMap, 3.98, 0.845, 0.55, -Math.PI / 2);
      /* 敞开的剑匣 */
      box(0.8, 0.1, 0.3, matWoodLight, 3.98, 0.9, 0.55);
      box(0.82, 0.14, 0.04, matWoodDark, 3.98, 0.96, 0.4);
      box(0.82, 0.14, 0.04, matWoodDark, 3.98, 0.96, 0.7);
      plane(0.72, 0.24, matCloth, 3.98, 0.955, 0.55, -Math.PI / 2);
      const lid = box(0.84, 0.05, 0.34, matWoodLight, 3.98, 1.06, 0.86, -0.6, 0, 0);
      lid.position.z = 0.82;
      /* 撬痕（浅色划痕）与半截封蜡、腰牌铜钉 */
      box(0.2, 0.006, 0.018, matSteel, 3.76, 0.962, 0.55, 0, 0.4);
      box(0.18, 0.006, 0.018, matSteel, 3.8, 0.962, 0.6, 0, -0.2);
      const wax = new T.Mesh(new T.SphereGeometry(0.06, 10, 8), matRed);
      wax.position.set(4.12, 0.96, 0.48);
      wax.scale.set(1.2, 0.7, 1);
      group.add(wax);
      box(0.07, 0.015, 0.09, matGold, 4.16, 0.955, 0.62, 0, 0.4);
      cyl(0.02, 0.02, 0.02, 8, matGold, 3.82, 0.955, 0.66);

      /* ---------- 南墙：前院门 ---------- */

      box(1.5, 2.6, 0.12, matWoodDark, -1.4, 1.3, 3.72);
      plane(1.24, 2.38, matDoorA, -1.4, 1.22, 3.64, 0, Math.PI);
      box(1.7, 0.14, 0.2, matRedDark, -1.4, 2.66, 3.7);
      box(1.8, 0.1, 0.5, matStone, -1.4, 0.05, 3.5);

      /* ---------- 北墙：藏书阁门 ---------- */

      box(1.5, 2.6, 0.12, matWoodDark, 2.9, 1.3, -3.8);
      plane(1.24, 2.38, matDoorB, 2.9, 1.22, -3.72);
      box(1.7, 0.14, 0.2, matRedDark, 2.9, 2.66, -3.76);
      box(1.7, 0.06, 0.4, matStone, 2.9, 0.03, -3.64);
      /* 门侧小灯 */
      cyl(0.09, 0.11, 0.2, 12, matGlow, 2.0, 2.05, -3.7);
      const libDoorLight = new T.PointLight(0xffb86e, 4.5, 6.5, 2);
      libDoorLight.position.set(2.0, 2.05, -3.4);
      group.add(libDoorLight);

      /* ---------- 灯光 ---------- */

      group.add(new T.AmbientLight(0x887766, 0.45));
      group.add(new T.HemisphereLight(0xc4aa88, 0x3a2e24, 1.15));
      const ceilLamp = new T.PointLight(0xffcf98, 10.0, 12.0, 2);
      ceilLamp.position.set(0, 3.0, 1.2);
      group.add(ceilLamp);
      const altarLight = new T.PointLight(0xffb060, 8.0, 8.0, 2);
      altarLight.position.set(0.1, 1.9, -1.2);
      group.add(altarLight);
      const eastLamp = new T.PointLight(0xffc27a, 5.5, 8.0, 2);
      eastLamp.position.set(3.5, 2.2, 0.6);
      group.add(eastLamp);

      return group;
    }
  });
})(window);
