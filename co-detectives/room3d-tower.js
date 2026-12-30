/* 合议侦探 · 听风塔顶 3D 场景定义 */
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
    id: 'tower',
    bounds: { minX: -4.0, maxX: 4.0, minZ: -3.8, maxZ: 3.6, height: 4.2 },
    eyeHeight: 1.6,
    spawn: { x: 0.3, z: 2.4, yaw: 0, pitch: 0 },
    fog: { color: 0x18212c, density: 0.011 },
    colliders: [
      { minX: -1.15, maxX: 1.15, minZ: -1.5, maxZ: 0.8 },
      { minX: -3.35, maxX: -2.45, minZ: -2.25, maxZ: -1.55 },
      { minX: 3.6, maxX: 4.0, minZ: -0.35, maxZ: 1.15 },
      { minX: -0.35, maxX: 2.45, minZ: -3.8, maxZ: -3.45 }
    ],
    anchors: {
      'tower-inscription': { x: -2.9, y: 1.4, z: -1.45 },
      'tower-window': { x: 3.72, y: 1.55, z: 0.4 },
      'tower-array': { x: 0, y: 1.42, z: -0.35 },
      'tower-chamber': { x: 1.05, y: 1.45, z: -3.3 },
      'tower-lamp-oil': { x: -3.4, y: 1.2, z: 0.9 },
      'tower-old-plan': { x: -3.55, y: 1.15, z: -2.35 },
      'tower-to-pharmacy': { x: -2.5, y: 1.42, z: 3.38 }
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

      /* 塔顶石地 */
      const floorTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(901);
        g.fillStyle = '#1c252b';
        g.fillRect(0, 0, w, h);
        const n = 4;
        const s = w / n;
        for (let row = 0; row < n; row++) {
          for (let col = 0; col < n; col++) {
            const x = col * s;
            const y = row * s;
            const base = ['#333c40', '#2c3539', '#394347', '#283135'][Math.floor(r() * 4)];
            g.fillStyle = base;
            g.fillRect(x + 4, y + 4, s - 8, s - 8);
            for (let i = 0; i < 14; i++) {
              g.fillStyle = r() > 0.5 ? 'rgba(170,190,200,.05)' : 'rgba(0,0,0,.2)';
              g.fillRect(x + 10 + r() * (s - 36), y + 10 + r() * (s - 34), 5 + r() * 24, 2 + r() * 6);
            }
            g.strokeStyle = 'rgba(0,0,0,.68)';
            g.lineWidth = 3;
            g.strokeRect(x + 3, y + 3, s - 6, s - 6);
            g.strokeStyle = 'rgba(160,180,190,.07)';
            g.lineWidth = 1.5;
            g.strokeRect(x + 7, y + 7, s - 14, s - 14);
          }
        }
        for (let i = 0; i < 30; i++) {
          g.fillStyle = 'rgba(140,164,180,.05)';
          g.fillRect(r() * w, r() * h, 10 + r() * 30, 2 + r() * 3);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(3.6, 3.4);

      /* 塔壁青石砖 */
      const wallTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(907);
        g.fillStyle = '#2a3238';
        g.fillRect(0, 0, w, h);
        const bh = 42;
        const bw = 96;
        for (let row = 0; row < Math.ceil(h / bh); row++) {
          const y = row * bh;
          const off = (row % 2) ? bw / 2 : 0;
          for (let x = -bw; x < w + bw; x += bw) {
            const tone = 0.82 + r() * 0.32;
            g.fillStyle = 'rgb(' + Math.round(46 * tone) + ',' + Math.round(54 * tone) + ',' + Math.round(58 * tone) + ')';
            g.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
            g.strokeStyle = 'rgba(0,0,0,.55)';
            g.lineWidth = 2.5;
            g.strokeRect(x + off + 3, y + 3, bw - 6, bh - 6);
            g.strokeStyle = 'rgba(150,172,182,.06)';
            g.lineWidth = 1;
            g.strokeRect(x + off + 7, y + 7, bw - 14, bh - 14);
          }
        }
        for (let i = 0; i < 60; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(10,12,14,.3)' : 'rgba(110,132,144,.06)';
          g.fillRect(r() * w, r() * h, 2 + r() * 6, 20 + r() * 70);
        }
        for (let i = 0; i < 26; i++) {
          g.fillStyle = 'rgba(52,72,60,.16)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 10 + r() * 30, 7 + r() * 18, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      });
      wallTex.wrapS = wallTex.wrapT = T.RepeatWrapping;
      wallTex.repeat.set(2.4, 1.6);

      /* 青铜星盘 */
      const starPlateTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(911);
        const gr = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 256);
        gr.addColorStop(0, '#a98438');
        gr.addColorStop(0.6, '#7e6228');
        gr.addColorStop(1, '#3e3014');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(40,28,10,.65)';
        [220, 178, 132, 86].forEach(function (rad) {
          g.lineWidth = rad > 150 ? 6 : 4;
          g.beginPath();
          g.arc(w / 2, h / 2, rad, 0, Math.PI * 2);
          g.stroke();
        });
        g.strokeStyle = 'rgba(232,206,140,.55)';
        g.lineWidth = 3;
        for (let i = 0; i < 28; i++) {
          const a = i * Math.PI * 2 / 28;
          g.beginPath();
          g.moveTo(w / 2 + Math.cos(a) * 196, h / 2 + Math.sin(a) * 196);
          g.lineTo(w / 2 + Math.cos(a) * 220, h / 2 + Math.sin(a) * 220);
          g.stroke();
          g.fillStyle = 'rgba(240,216,150,.7)';
          g.beginPath();
          g.arc(w / 2 + Math.cos(a + 0.11) * 178, h / 2 + Math.sin(a + 0.11) * 178, 3.5, 0, Math.PI * 2);
          g.fill();
        }
        /* 四道门形纹路 */
        g.strokeStyle = 'rgba(30,20,8,.7)';
        g.lineWidth = 6;
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + Math.PI / 4;
          const cx = w / 2 + Math.cos(a) * 178;
          const cy = h / 2 + Math.sin(a) * 178;
          g.save();
          g.translate(cx, cy);
          g.rotate(a + Math.PI / 2);
          g.strokeRect(-22, -30, 44, 58);
          g.beginPath();
          g.moveTo(0, -30);
          g.lineTo(0, 28);
          g.stroke();
          g.restore();
        }
        /* 中央听风铜牌 */
        g.fillStyle = '#c8a250';
        g.beginPath();
        g.arc(w / 2, h / 2, 70, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#4a3616';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(w / 2, h / 2, 70, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = 'rgba(44,30,12,.85)';
        g.font = 'bold 46px serif';
        g.textAlign = 'center';
        g.fillText('听风', w / 2, h / 2 + 16);
        g.textAlign = 'left';
        /* 铜锈 */
        for (let i = 0; i < 120; i++) {
          g.fillStyle = r() > 0.45 ? 'rgba(60,96,72,.14)' : 'rgba(0,0,0,.14)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 4 + r() * 16, 3 + r() * 10, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      });

      /* 塔顶铭碑 */
      const steleTex = canvasTex(256, 420, function (g, w, h) {
        const r = rng(919);
        g.fillStyle = '#2c3336';
        g.fillRect(0, 0, w, h);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, 'rgba(140,160,166,.14)');
        gr.addColorStop(0.5, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,.3)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(150,170,174,.25)';
        g.lineWidth = 5;
        g.strokeRect(10, 10, w - 20, h - 20);
        /* 竖排碑文 */
        const cols = [
          { x: 196, text: '四门既开' },
          { x: 152, text: '取四钥之末' },
          { x: 108, text: '由内而外' },
          { x: 64, text: '合为一锁' }
        ];
        g.fillStyle = 'rgba(18,16,12,.92)';
        g.font = 'bold 28px serif';
        g.textAlign = 'center';
        cols.forEach(function (c) {
          for (let i = 0; i < c.text.length; i++) {
            g.fillText(c.text[i], c.x, 62 + i * 38);
          }
        });
        g.fillStyle = 'rgba(22,20,16,.78)';
        g.font = '17px serif';
        const side = '星盘归位暗室自启';
        for (let i = 0; i < side.length; i++) {
          g.fillText(side[i], 232, 70 + i * 26);
        }
        g.font = '13px serif';
        const side2 = '内者塔门也外者前院也';
        for (let i = 0; i < side2.length; i++) {
          g.fillText(side2[i], 26, 78 + i * 20);
        }
        g.textAlign = 'left';
        for (let i = 0; i < 120; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(190,206,212,.04)' : 'rgba(0,0,0,.16)';
          g.fillRect(r() * w, r() * h, 2 + r() * 8, 2 + r() * 10);
        }
        for (let i = 0; i < 14; i++) {
          g.fillStyle = 'rgba(54,74,60,.16)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 8 + r() * 20, 5 + r() * 12, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      });

      /* 塔窗夜景：夜崖、绳痕与药渍 */
      const windowTex = canvasTex(256, 320, function (g, w, h) {
        const r = rng(929);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#081320');
        gr.addColorStop(0.55, '#11202f');
        gr.addColorStop(1, '#0a1218');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 月 */
        const moon = g.createRadialGradient(w * 0.72, h * 0.22, 2, w * 0.72, h * 0.22, 46);
        moon.addColorStop(0, 'rgba(220,232,244,.85)');
        moon.addColorStop(0.35, 'rgba(170,196,220,.35)');
        moon.addColorStop(1, 'rgba(170,196,220,0)');
        g.fillStyle = moon;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(226,236,246,.85)';
        g.beginPath();
        g.arc(w * 0.72, h * 0.22, 14, 0, Math.PI * 2);
        g.fill();
        /* 远崖 */
        g.fillStyle = 'rgba(8,14,20,.92)';
        g.beginPath();
        g.moveTo(0, h * 0.62);
        g.lineTo(50, h * 0.44);
        g.lineTo(110, h * 0.56);
        g.lineTo(170, h * 0.4);
        g.lineTo(226, h * 0.54);
        g.lineTo(w, h * 0.48);
        g.lineTo(w, h);
        g.lineTo(0, h);
        g.closePath();
        g.fill();
        /* 檐下竹篮轮廓 */
        g.strokeStyle = 'rgba(120,104,70,.6)';
        g.lineWidth = 3;
        g.strokeRect(w * 0.58, h * 0.82, 34, 26);
        g.beginPath();
        g.moveTo(w * 0.58, h * 0.82);
        g.quadraticCurveTo(w * 0.58 + 17, h * 0.74, w * 0.58 + 34, h * 0.82);
        g.stroke();
        /* 窗棂 */
        g.strokeStyle = '#0e0a07';
        g.lineWidth = 12;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
        g.moveTo(0, h / 3); g.lineTo(w, h / 3);
        g.moveTo(0, h * 2 / 3); g.lineTo(w, h * 2 / 3);
        g.stroke();
        /* 窗台绳痕 */
        g.strokeStyle = 'rgba(150,126,84,.75)';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(w * 0.36, h * 0.93);
        g.quadraticCurveTo(w * 0.46, h * 0.84, w * 0.6, h * 0.92);
        g.stroke();
        /* 药渍 */
        g.fillStyle = 'rgba(88,58,24,.45)';
        g.beginPath();
        g.ellipse(w * 0.74, h * 0.94, 26, 10, 0, 0, Math.PI * 2);
        g.fill();
        /* 雨丝与风尘 */
        g.strokeStyle = 'rgba(170,200,224,.16)';
        g.lineWidth = 1.2;
        for (let i = 0; i < 60; i++) {
          const x = r() * w;
          const y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - 4, y + 14);
          g.stroke();
        }
      });

      /* 药庐门 */
      const doorTex = canvasTex(256, 384, function (g, w, h) {
        const r = rng(937);
        g.fillStyle = '#30241a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#130c07';
        g.lineWidth = 7;
        g.strokeRect(6, 6, w - 12, h - 12);
        [[22, 24, 92, 150], [142, 24, 92, 150], [22, 196, 92, 162], [142, 196, 92, 162]].forEach(function (p) {
          g.fillStyle = '#3e2e20';
          g.fillRect(p[0], p[1], p[2], p[3]);
          g.strokeStyle = '#120b06';
          g.lineWidth = 4;
          g.strokeRect(p[0], p[1], p[2], p[3]);
          g.strokeStyle = 'rgba(120,96,60,.3)';
          g.lineWidth = 1.5;
          g.strokeRect(p[0] + 6, p[1] + 6, p[2] - 12, p[3] - 12);
        });
        g.fillStyle = '#b08a46';
        g.beginPath(); g.arc(w - 46, h * 0.5, 15, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#241a10';
        g.beginPath(); g.arc(w - 46, h * 0.5, 5, 0, Math.PI * 2); g.fill();
        g.fillRect(w - 48, h * 0.5, 4, 16);
        for (let i = 0; i < 110; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,220,170,.03)' : 'rgba(0,0,0,.15)';
          g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 12);
        }
      });

      /* 石壁刻纹（暗室） */
      const chamberTex = canvasTex(256, 320, function (g, w, h) {
        const r = rng(941);
        g.fillStyle = '#3a444a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.5)';
        g.lineWidth = 2.5;
        for (let y = 0; y <= h; y += 40) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = ((y / 40) % 2) ? 42 : 0;
          for (let x = off; x < w; x += 84) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 40); g.stroke();
          }
        }
        g.strokeStyle = 'rgba(8,10,12,.8)';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(w / 2, 0);
        g.lineTo(w / 2, h);
        g.stroke();
        /* 隐约门形凹槽 */
        g.strokeStyle = 'rgba(120,140,150,.22)';
        g.lineWidth = 4;
        g.strokeRect(w / 2 - 72, 60, 144, h - 120);
        g.strokeStyle = 'rgba(120,140,150,.14)';
        g.beginPath();
        g.arc(w / 2, h * 0.44, 22, 0, Math.PI * 2);
        g.stroke();
        for (let i = 0; i < 160; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(190,206,212,.04)' : 'rgba(0,0,0,.16)';
          g.fillRect(r() * w, r() * h, 2 + r() * 8, 2 + r() * 8);
        }
      });

      /* 窗台药渍 */
      const stainTex = canvasTex(128, 96, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 54);
        gr.addColorStop(0, 'rgba(96,62,26,.75)');
        gr.addColorStop(0.6, 'rgba(82,52,22,.4)');
        gr.addColorStop(1, 'rgba(82,52,22,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(w / 2, h / 2, 54, 38, 0, 0, Math.PI * 2);
        g.fill();
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.82, metalness: 0.1 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.06 });
      const matStone = new T.MeshStandardMaterial({ color: 0x5c6468, roughness: 0.86 });
      const matStoneLight = new T.MeshStandardMaterial({ color: 0x788084, roughness: 0.8 });
      const matStoneDark = new T.MeshStandardMaterial({ color: 0x3e474d, roughness: 0.86 });
      const matWood = new T.MeshStandardMaterial({ color: 0x55402a, roughness: 0.74 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x30241a, roughness: 0.82 });
      const matBronze = new T.MeshStandardMaterial({ color: 0x8a6d30, roughness: 0.42, metalness: 0.82 });
      const matBronzeLight = new T.MeshStandardMaterial({ color: 0xc29c4c, roughness: 0.36, metalness: 0.86 });
      const matGold = new T.MeshStandardMaterial({ color: 0xb18a48, roughness: 0.38, metalness: 0.84 });
      const matRope = new T.MeshStandardMaterial({ color: 0x8a7a56, roughness: 0.95 });
      const matStarPlate = new T.MeshStandardMaterial({ map: starPlateTex, roughness: 0.48, metalness: 0.55 });
      const matStele = new T.MeshStandardMaterial({ map: steleTex, roughness: 0.88 });
      const matWindow = new T.MeshBasicMaterial({ map: windowTex, toneMapped: false });
      const matDoor = new T.MeshStandardMaterial({ map: doorTex, roughness: 0.74 });
      const matChamber = new T.MeshStandardMaterial({ map: chamberTex, roughness: 0.9 });
      const matStain = new T.MeshBasicMaterial({ map: stainTex, transparent: true, depthWrite: false, toneMapped: false });
      const matGlow = new T.MeshBasicMaterial({ color: 0xffc878, toneMapped: false });
      const matSeam = new T.MeshStandardMaterial({ color: 0x0b0e10, roughness: 0.95 });
      const matRoof = new T.MeshStandardMaterial({ color: 0x11161a, roughness: 0.92 });

      /* ---------- 房间外壳 ---------- */

      plane(8.2, 7.6, matFloor, 0, 0, -0.1, -Math.PI / 2);
      plane(8.2, 7.6, matRoof, 0, 4.3, -0.1, Math.PI / 2);
      box(8.5, 4.3, 0.16, matWall, 0, 2.15, -3.88);
      box(8.5, 4.3, 0.16, matWall, 0, 2.15, 3.68);
      box(0.16, 4.3, 7.56, matWall, -4.08, 2.15, -0.1);
      box(0.16, 4.3, 7.56, matWall, 4.08, 2.15, -0.1);

      /* 角柱与顶梁 */
      [[-3.85, -3.65], [3.85, -3.65], [-3.85, 3.45], [3.85, 3.45]].forEach(function (p) {
        box(0.34, 4.3, 0.34, matStoneDark, p[0], 2.15, p[1]);
        box(0.44, 0.16, 0.44, matStone, p[0], 0.08, p[1]);
        box(0.44, 0.16, 0.44, matStone, p[0], 3.84, p[1]);
      });
      box(8.2, 0.18, 0.16, matWoodDark, 0, 4.18, -3.64);
      box(8.2, 0.18, 0.16, matWoodDark, 0, 4.18, 3.44);
      box(0.16, 0.18, 7.2, matWoodDark, -3.84, 4.18, -0.1);
      box(0.16, 0.18, 7.2, matWoodDark, 3.84, 4.18, -0.1);

      /* ---------- 中央：青铜星盘石台 ---------- */

      const px = 0;
      const pz = -0.35;
      cyl(1.12, 1.24, 0.72, 24, matStone, px, 0.36, pz);
      cyl(1.08, 1.08, 0.08, 24, matStoneLight, px, 0.76, pz);
      /* 石台四向纹路 */
      [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach(function (a) {
        box(0.14, 0.04, 0.3, matStoneDark, px + Math.cos(a) * 1.0, 0.5, pz + Math.sin(a) * 1.0, 0, -a + Math.PI / 2, 0);
      });
      /* 铜盘 */
      cyl(0.84, 0.86, 0.14, 30, matBronze, px, 0.87, pz);
      const plateTop = new T.Mesh(new T.CircleGeometry(0.79, 36), matStarPlate);
      plateTop.rotation.x = -Math.PI / 2;
      plateTop.position.set(px, 0.95, pz);
      group.add(plateTop);
      /* 四枚数轮 */
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const wx = px + Math.cos(a) * 0.58;
        const wz = pz + Math.sin(a) * 0.58;
        cyl(0.1, 0.11, 0.06, 14, matBronzeLight, wx, 0.98, wz);
        cyl(0.035, 0.035, 0.08, 8, matGold, wx, 1.0, wz);
      }
      /* 盘心听风铜牌 */
      box(0.18, 0.03, 0.12, matBronzeLight, px, 0.985, pz);
      cyl(0.035, 0.035, 0.05, 10, matGold, px - 0.1, 0.99, pz);
      cyl(0.035, 0.035, 0.05, 10, matGold, px + 0.1, 0.99, pz);

      /* ---------- 西侧：塔顶铭碑 ---------- */

      box(0.96, 0.32, 0.66, matStoneDark, -2.9, 0.16, -1.9);
      box(0.78, 2.0, 0.22, matStone, -2.9, 1.3, -1.9);
      plane(0.66, 1.8, matStele, -2.9, 1.3, -1.78);
      box(0.96, 0.14, 0.4, matStoneDark, -2.9, 2.36, -1.9);
      box(0.2, 0.2, 0.12, matStone, -2.9, 2.5, -1.9);

      /* ---------- 东侧：塔窗 ---------- */

      box(0.14, 2.14, 1.64, matWoodDark, 4.0, 1.86, 0.4);
      plane(1.3, 1.74, matWindow, 3.92, 1.86, 0.4, 0, -Math.PI / 2);
      box(0.34, 0.1, 1.74, matStone, 3.9, 0.8, 0.4);
      box(0.18, 0.14, 1.8, matWood, 3.98, 2.98, 0.4);
      /* 窗台绳痕与药渍 */
      cyl(0.022, 0.022, 0.9, 6, matRope, 3.88, 1.28, 0.14, 0, 0, 0.12);
      plane(0.32, 0.2, matStain, 3.86, 0.855, 0.56, -Math.PI / 2);
      /* 窗下竹篮暗影 */
      cyl(0.16, 0.13, 0.24, 10, matWoodDark, 4.2, 0.42, 0.4);

      /* ---------- 北侧：暗室石壁 ---------- */

      box(1.16, 3.3, 0.16, matChamber, 0.42, 1.65, -3.74);
      box(1.16, 3.3, 0.16, matWall, 1.68, 1.65, -3.74);
      box(0.06, 3.3, 0.14, matSeam, 1.05, 1.65, -3.76);
      box(2.72, 0.14, 0.34, matStone, 1.05, 3.38, -3.68);
      box(0.4, 0.4, 0.08, matStone, 1.05, 2.5, -3.66);
      plane(0.3, 0.3, matBronze, 1.05, 2.5, -3.61);
      cyl(0.05, 0.05, 0.05, 10, matGold, 1.05, 2.5, -3.57, Math.PI / 2);
      /* 石壁两侧暗窗 */
      box(0.12, 1.3, 0.8, matWoodDark, -3.99, 2.0, 0.9);
      plane(0.68, 1.1, matWindow, -3.92, 2.0, 0.9, 0, Math.PI / 2);

      /* ---------- 南墙：药庐门 ---------- */

      box(1.5, 2.6, 0.12, matWoodDark, -2.5, 1.3, 3.58);
      plane(1.24, 2.38, matDoor, -2.5, 1.22, 3.5, 0, Math.PI);
      box(1.7, 0.14, 0.2, matWood, -2.5, 2.66, 3.56);
      box(1.8, 0.06, 0.4, matStone, -2.5, 0.03, 3.38);
      cyl(0.09, 0.11, 0.2, 12, matGlow, -1.62, 2.1, 3.5);
      const doorLight = new T.PointLight(0xffb86e, 5.0, 7.0, 2);
      doorLight.position.set(-1.4, 2.1, 3.3);
      group.add(doorLight);
      /* 门旁铁链装饰 */
      for (let i = 0; i < 6; i++) {
        cyl(0.025, 0.025, 0.14, 6, matStoneDark, -3.5, 2.6 - i * 0.16, 3.5);
      }

      /* ---------- 其他陈设 ---------- */

      box(1.2, 0.12, 0.4, matStone, -3.3, 0.56, 2.6);
      box(0.2, 0.5, 0.36, matStoneDark, -3.7, 0.28, 2.6);
      box(0.2, 0.5, 0.36, matStoneDark, -2.9, 0.28, 2.6);
      /* 地面散落的星图残页 */
      plane(0.42, 0.3, matStele, 2.5, 0.014, 1.9, -Math.PI / 2, 0, 0.5);
      plane(0.34, 0.26, matStele, 2.2, 0.016, -1.7, -Math.PI / 2, 0, -0.3);

      /* ---------- 灯光 ---------- */

      group.add(new T.AmbientLight(0x6e8198, 0.55));
      group.add(new T.HemisphereLight(0xa6bcd6, 0x2c333b, 1.3));
      const moon = new T.DirectionalLight(0xaac8ec, 1.4);
      moon.position.set(5, 7, 3);
      group.add(moon);
      const plateLight = new T.PointLight(0xffc070, 6.5, 8.5, 2);
      plateLight.position.set(0, 1.9, -0.2);
      group.add(plateLight);
      const winLight = new T.PointLight(0x86b6d8, 7.0, 9.0, 2);
      winLight.position.set(3.3, 1.9, 0.4);
      group.add(winLight);
      const chamberFill = new T.PointLight(0x8098b4, 5.0, 7.5, 2);
      chamberFill.position.set(1.0, 2.2, -2.6);
      group.add(chamberFill);
      const steleLight = new T.PointLight(0x9ab4d0, 4.5, 7.0, 2);
      steleLight.position.set(-2.6, 2.0, -1.0);
      group.add(steleLight);

      return group;
    }
  });
})(window);
