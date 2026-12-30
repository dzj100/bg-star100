/* 合议侦探 · 客房 3D 场景定义 */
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
    id: 'guestroom',
    bounds: { minX: -4.0, maxX: 4.0, minZ: -3.2, maxZ: 3.2, height: 2.9 },
    eyeHeight: 1.6,
    spawn: { x: 0, z: 2.65, yaw: 0, pitch: -3 },
    fog: { color: 0x110d09, density: 0.024 },
    colliders: [
      { minX: -3.45, maxX: -1.85, minZ: -3.2, maxZ: -0.35 },
      { minX: -0.9, maxX: 0.1, minZ: -3.2, maxZ: -2.85 },
      { minX: 0.8, maxX: 2.6, minZ: -3.2, maxZ: -2.7 },
      { minX: -0.8, maxX: 1.0, minZ: -1.65, maxZ: -0.85 },
      { minX: 1.2, maxX: 1.7, minZ: -0.25, maxZ: 0.25 },
      { minX: 2.9, maxX: 4.0, minZ: 0.25, maxZ: 1.35 },
      { minX: -3.95, maxX: -3.15, minZ: 1.05, maxZ: 1.75 },
      { minX: 1.0, maxX: 1.5, minZ: -1.4, maxZ: -0.92 },
      { minX: 1.72, maxX: 2.68, minZ: 2.78, maxZ: 3.2 },
      { minX: -3.98, maxX: -3.42, minZ: 2.1, maxZ: 2.9 }
    ],
    anchors: {
      'guest-bed': { x: -2.65, y: 1.05, z: -1.4 },
      'guest-letter': { x: 0.05, y: 1.25, z: -1.25 },
      'guest-bag': { x: 1.45, y: 0.8, z: 0.0 },
      'guest-basin': { x: 3.35, y: 1.15, z: 0.8 },
      'guest-coat': { x: -3.5, y: 1.45, z: 1.4 }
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
        const r = rng(401);
        g.fillStyle = '#332417';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) {
          g.fillStyle = 'rgba(0,0,0,.42)';
          g.fillRect(0, y + 29, w, 3);
          const off = (y / 32) % 2 ? 64 : 0;
          g.fillStyle = 'rgba(0,0,0,.3)';
          g.fillRect(off, y, 2, 30);
          g.fillRect((off + 128) % w, y, 2, 30);
        }
        for (let i = 0; i < 650; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(150,108,64,' + (r() * 0.1).toFixed(3) + ')' : 'rgba(0,0,0,' + (r() * 0.2).toFixed(3) + ')';
          g.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 2);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(4, 3.2);

      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(409);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#3b382c');
        gr.addColorStop(0.5, '#343126');
        gr.addColorStop(0.51, '#281c12');
        gr.addColorStop(1, '#1a110a');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 褪色碎花壁纸 */
        for (let y = 16; y < h * 0.5; y += 34) {
          for (let x = (Math.floor(y / 34) % 2 ? 18 : 34); x < w; x += 44) {
            g.fillStyle = 'rgba(190,170,128,.07)';
            g.beginPath();
            g.arc(x, y, 2.5, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = 'rgba(120,140,110,.05)';
            g.beginPath();
            g.ellipse(x + 9, y + 10, 4, 2, 0.6, 0, Math.PI * 2);
            g.fill();
          }
        }
        /* 水渍斑驳 */
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(16,12,8,.16)';
          g.beginPath();
          g.ellipse(r() * w, r() * h * 0.5, 24 + r() * 40, 14 + r() * 26, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
        const baseY = h * 0.51;
        g.fillStyle = '#26190f';
        g.fillRect(0, baseY, w, h - baseY);
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, baseY); g.lineTo(w, baseY); g.stroke();
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, baseY); g.lineTo(x, h); g.stroke();
        }
        for (let x = 18; x < w; x += 128) {
          g.strokeStyle = 'rgba(118,82,46,.3)';
          g.lineWidth = 2;
          g.strokeRect(x, baseY + 16, 96, h - baseY - 44);
        }
        g.fillStyle = 'rgba(10,6,4,.6)';
        g.fillRect(0, h - 16, w, 16);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(4, 1);

      const windowTex = canvasTex(256, 512, function (g, w, h) {
        const r = rng(419);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#0a1421');
        gr.addColorStop(0.55, '#132336');
        gr.addColorStop(1, '#172a2b');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(4,10,12,.86)';
        for (let i = 0; i < 11; i++) {
          g.beginPath();
          g.ellipse(r() * w, h * 0.42 + r() * h * 0.55, 36 + r() * 76, 60 + r() * 98, 0, 0, Math.PI * 2);
          g.fill();
        }
        const lamp = g.createRadialGradient(w * 0.32, h * 0.76, 2, w * 0.32, h * 0.76, 72);
        lamp.addColorStop(0, 'rgba(255,196,112,.42)');
        lamp.addColorStop(1, 'rgba(255,196,112,0)');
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
        for (let i = 0; i < 55; i++) {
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

      const quiltTex = canvasTex(256, 256, function (g, w, h) {
        /* 客房被褥：素色被子 */
        g.fillStyle = '#6a6152';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(40,34,26,.4)';
        g.lineWidth = 2;
        for (let i = -h; i < w; i += 26) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
          g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
        }
        g.fillStyle = 'rgba(220,208,180,.16)';
        g.beginPath();
        g.ellipse(w * 0.32, h * 0.6, 34, 26, 0.4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(70,60,44,.28)';
        g.beginPath();
        g.ellipse(w * 0.62, h * 0.32, 28, 20, -0.3, 0, Math.PI * 2);
        g.fill();
        const r = rng(421);
        for (let i = 0; i < 400; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,240,210,.035)' : 'rgba(0,0,0,.1)';
          g.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2);
        }
      });

      const letterTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#d8ccb2';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(60,44,28,.42)';
        g.lineWidth = 2;
        for (let y = 36; y < h - 22; y += 17) {
          g.beginPath(); g.moveTo(22, y); g.lineTo(w - 22, y - 2); g.stroke();
        }
        g.fillStyle = 'rgba(44,30,18,.72)';
        g.font = 'bold 20px serif';
        g.fillText('贤弟亲启', w - 120, 44);
        g.fillStyle = 'rgba(130,38,30,.8)';
        g.fillRect(w - 62, h - 78, 26, 26);
      });

      const basinTex = canvasTex(128, 128, function (g, w, h) {
        /* 铜盆水光，水面带极淡血色 */
        const gr = g.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
        gr.addColorStop(0, '#6f7a7a');
        gr.addColorStop(0.7, '#9a7a5c');
        gr.addColorStop(1, '#5a3d24');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(116,40,30,.22)';
        g.beginPath();
        g.ellipse(w * 0.56, h * 0.52, 22, 13, 0.4, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,.16)';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(w * 0.4, h * 0.4, 16, 6, 0.5, 0, Math.PI * 2);
        g.stroke();
      });

      const rugTex = canvasTex(256, 192, function (g, w, h) {
        const r = rng(431);
        g.fillStyle = '#4c3a2a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#9a7a52';
        g.lineWidth = 6;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.strokeStyle = '#2a1e14';
        g.lineWidth = 4;
        g.strokeRect(20, 20, w - 40, h - 40);
        g.strokeStyle = 'rgba(190,160,116,.3)';
        g.lineWidth = 3;
        g.strokeRect(34, 34, w - 68, h - 68);
        for (let i = 0; i < 500; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(240,214,170,.04)' : 'rgba(0,0,0,.16)';
          g.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2);
        }
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.68, metalness: 0.08 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0.03 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x15100b, roughness: 0.95 });
      const matRug = new T.MeshStandardMaterial({ map: rugTex, roughness: 0.96 });
      const matWood = new T.MeshStandardMaterial({ color: 0x3c2818, roughness: 0.62, metalness: 0.1 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x20140b, roughness: 0.72, metalness: 0.12 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x5c3f27, roughness: 0.66 });
      const matBrass = new T.MeshStandardMaterial({ color: 0xb28b48, roughness: 0.38, metalness: 0.82 });
      const matCopper = new T.MeshStandardMaterial({ color: 0x9a6a3c, roughness: 0.36, metalness: 0.78 });
      const matWindow = new T.MeshBasicMaterial({ map: windowTex, toneMapped: false });
      const matQuilt = new T.MeshStandardMaterial({ map: quiltTex, roughness: 0.96 });
      const matSheet = new T.MeshStandardMaterial({ color: 0xbdb29a, roughness: 0.96 });
      const matPillow = new T.MeshStandardMaterial({ color: 0xcabfa6, roughness: 0.96 });
      const matCurtain = new T.MeshStandardMaterial({ color: 0x3e3222, roughness: 0.96 });
      const matLampGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matLetter = new T.MeshStandardMaterial({ map: letterTex, roughness: 0.92 });
      const matBag = new T.MeshStandardMaterial({ color: 0x3e2a1a, roughness: 0.6 });
      const matBagStrap = new T.MeshStandardMaterial({ color: 0x24160c, roughness: 0.7 });
      const matBasin = new T.MeshStandardMaterial({ map: basinTex, roughness: 0.32, metalness: 0.6 });
      const matBasinBowl = new T.MeshStandardMaterial({ color: 0x8a5f38, roughness: 0.35, metalness: 0.72 });
      const matCoat = new T.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.94 });
      const matCoatDark = new T.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.94 });
      const matSkin = new T.MeshStandardMaterial({ color: 0xb98b6a, roughness: 0.8 });
      const matPlant = new T.MeshStandardMaterial({ color: 0x2e4430, roughness: 0.9 });
      const matPot = new T.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.88 });
      const matFire = new T.MeshBasicMaterial({ color: 0xff9a3c, toneMapped: false });

      /* ---------- 房间外壳 ---------- */

      plane(8, 6.4, matFloor, 0, 0, 0, -Math.PI / 2);
      plane(8, 6.4, matCeil, 0, 2.9, 0, Math.PI / 2);
      box(8.32, 2.9, 0.16, matWall, 0, 1.45, -3.28);
      box(8.32, 2.9, 0.16, matWall, 0, 1.45, 3.28);
      box(0.16, 2.9, 6.72, matWall, -4.08, 1.45, 0);
      box(0.16, 2.9, 6.72, matWall, 4.08, 1.45, 0);

      /* 踢脚线、腰线、顶角线 */
      box(7.9, 0.14, 0.08, matWoodDark, 0, 0.07, -3.16);
      box(7.9, 0.14, 0.08, matWoodDark, 0, 0.07, 3.16);
      box(0.08, 0.14, 6.2, matWoodDark, -3.96, 0.07, 0);
      box(0.08, 0.14, 6.2, matWoodDark, 3.96, 0.07, 0);
      box(7.9, 0.08, 0.08, matWoodDark, 0, 1.36, -3.16);
      box(7.9, 0.08, 0.08, matWoodDark, 0, 1.36, 3.16);
      box(7.9, 0.1, 0.12, matWoodDark, 0, 2.84, -3.12);
      box(7.9, 0.1, 0.12, matWoodDark, 0, 2.84, 3.12);
      box(0.12, 0.1, 6.2, matWoodDark, -3.92, 2.84, 0);
      box(0.12, 0.1, 6.2, matWoodDark, 3.92, 2.84, 0);

      /* 床前小地毯 */
      plane(2.1, 1.5, matRug, -2.3, 0.012, 0.45, -Math.PI / 2);

      /* ---------- 西墙：雨窗 ---------- */

      box(0.12, 2.25, 1.6, matWoodDark, -4.02, 1.66, -1.85);
      plane(1.36, 1.96, matWindow, -3.94, 1.66, -1.85, 0, Math.PI / 2);
      box(0.26, 0.1, 1.7, matWood, -3.88, 0.64, -1.85);
      box(0.14, 0.14, 1.62, matWoodDark, -3.96, 2.76, -1.85);
      box(0.13, 2.42, 0.26, matCurtain, -3.92, 1.72, -2.78);
      box(0.13, 2.42, 0.26, matCurtain, -3.92, 1.72, -0.94);
      const winLight = new T.PointLight(0x84b2d6, 3.4, 6.2, 2);
      winLight.position.set(-3.2, 1.7, -1.85);
      group.add(winLight);

      /* ---------- 西北：床（主热点 guest-bed） ---------- */

      box(1.6, 0.36, 2.85, matWoodDark, -2.65, 0.2, -1.775);
      box(1.5, 0.22, 2.7, matSheet, -2.65, 0.48, -1.78);
      box(1.5, 0.16, 2.05, matQuilt, -2.65, 0.66, -1.42);
      box(1.52, 0.1, 0.42, matPillow, -2.65, 0.62, -2.85);
      const pillow2 = new T.Mesh(new T.SphereGeometry(0.24, 12, 10), matPillow);
      pillow2.position.set(-2.42, 0.7, -2.82);
      pillow2.scale.set(1.4, 0.42, 0.8);
      group.add(pillow2);
      /* 床头板与床尾板 */
      box(1.68, 1.12, 0.12, matWoodDark, -2.65, 0.56, -3.12);
      box(1.56, 0.8, 0.06, matWood, -2.65, 0.58, -3.05);
      box(1.64, 0.62, 0.1, matWoodDark, -2.65, 0.31, -0.38);
      box(0.12, 0.5, 0.12, matWoodDark, -3.36, 0.25, -3.06);
      box(0.12, 0.5, 0.12, matWoodDark, -1.94, 0.25, -3.06);
      /* 床脚小凳与叠放衣物 */
      box(0.52, 0.08, 0.42, matWoodLight, -2.65, 0.4, 0.05);
      box(0.46, 0.06, 0.36, matCoat, -2.65, 0.47, 0.05);
      box(0.05, 0.4, 0.05, matWoodDark, -2.87, 0.2, -0.11);
      box(0.05, 0.4, 0.05, matWoodDark, -2.43, 0.2, -0.11);
      box(0.05, 0.4, 0.05, matWoodDark, -2.87, 0.2, 0.21);
      box(0.05, 0.4, 0.05, matWoodDark, -2.43, 0.2, 0.21);

      /* ---------- 北墙：书柜、壁炉 ---------- */

      /* 书柜 */
      box(1.0, 2.1, 0.34, matWoodDark, -0.4, 1.05, -3.03);
      box(0.86, 1.9, 0.04, matWood, -0.4, 1.06, -2.84);
      for (let i = 0; i < 4; i++) {
        box(0.9, 0.04, 0.26, matWood, -0.4, 0.36 + i * 0.46, -2.84);
        for (let j = 0; j < 6; j++) {
          const bh = 0.2 + ((i * 7 + j * 3) % 4) * 0.035;
          const matBook = [matCoat, matBag, matCoatDark, matPlant, matSheet][(i + j) % 5];
          box(0.085, bh, 0.2, matBook, -0.76 + j * 0.13, 0.4 + i * 0.46 + bh / 2, -2.82, 0, 0, (j % 3 === 0 ? 0.06 : 0));
        }
      }
      /* 壁炉 */
      box(1.8, 1.9, 0.42, matWoodDark, 1.7, 0.95, -3.06);
      box(1.66, 1.12, 0.3, matWood, 1.7, 0.56, -2.86);
      plane(0.96, 0.82, matFire, 1.7, 0.5, -2.7);
      box(1.9, 0.12, 0.5, matWood, 1.7, 1.74, -3.0);
      /* 壁炉架摆件 */
      cyl(0.08, 0.06, 0.24, 10, matBrass, 1.1, 1.93, -3.0);
      cyl(0.06, 0.06, 0.18, 10, matPot, 2.3, 1.9, -3.0);
      box(0.22, 0.16, 0.04, matWoodDark, 1.66, 1.96, -3.04);
      const fireLight = new T.PointLight(0xff8c40, 3.6, 5.6, 2);
      fireLight.position.set(1.7, 0.8, -2.2);
      group.add(fireLight);

      /* ---------- 北侧中央：书桌（guest-letter 热点） ---------- */

      box(1.7, 0.08, 0.76, matWoodLight, 0.1, 0.76, -1.25);
      box(1.74, 0.05, 0.8, matWood, 0.1, 0.83, -1.25);
      box(0.08, 0.72, 0.68, matWoodDark, -0.66, 0.38, -1.25);
      box(0.08, 0.72, 0.68, matWoodDark, 0.86, 0.38, -1.25);
      box(0.64, 0.5, 0.04, matWood, 0.42, 0.48, -0.88);
      box(0.64, 0.5, 0.04, matWood, -0.24, 0.48, -0.88);
      cyl(0.022, 0.022, 0.04, 8, matBrass, 0.36, 0.5, -0.85, Math.PI / 2);
      cyl(0.022, 0.022, 0.04, 8, matBrass, -0.18, 0.5, -0.85, Math.PI / 2);
      /* 桌上台灯 */
      cyl(0.09, 0.11, 0.04, 14, matBrass, 0.72, 0.87, -1.42);
      cyl(0.022, 0.022, 0.32, 8, matBrass, 0.72, 1.04, -1.42);
      cyl(0.2, 0.12, 0.24, 16, new T.MeshStandardMaterial({ color: 0x3f4a34, roughness: 0.8 }), 0.72, 1.28, -1.42);
      cyl(0.12, 0.16, 0.12, 14, matLampGlow, 0.72, 1.2, -1.42);
      const deskLight = new T.PointLight(0xffd092, 3.6, 5.0, 2);
      deskLight.position.set(0.72, 1.25, -1.36);
      group.add(deskLight);
      /* 桌上摊开的信纸（guest-letter） */
      plane(0.46, 0.34, matLetter, 0.05, 0.865, -1.28, -Math.PI / 2, 0, 0.12);
      /* 信封与火漆 */
      box(0.26, 0.012, 0.17, new T.MeshStandardMaterial({ color: 0xc7b696, roughness: 0.9 }), -0.16, 0.862, -1.12, 0, 0.4, 0);
      cyl(0.032, 0.032, 0.012, 12, new T.MeshStandardMaterial({ color: 0x7c2a22, roughness: 0.5 }), -0.18, 0.87, -1.1);
      /* 墨水瓶与羽毛笔、书 */
      cyl(0.045, 0.05, 0.08, 10, matCoatDark, 0.44, 0.9, -1.1);
      cyl(0.006, 0.01, 0.26, 5, matSheet, 0.46, 1.04, -1.08, 0.3, 0, 0.35);
      box(0.2, 0.05, 0.28, matCoat, -0.56, 0.87, -1.38, 0, 0.25, 0);
      box(0.16, 0.04, 0.24, matBag, -0.56, 0.91, -1.38, 0, 0.25, 0);
      /* 书桌椅（桌东侧，面向书桌） */
      box(0.46, 0.07, 0.44, matWood, 1.22, 0.46, -1.15);
      box(0.42, 0.08, 0.4, matQuilt, 1.22, 0.53, -1.15);
      box(0.06, 0.6, 0.44, matWood, 1.44, 0.78, -1.15);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (l) {
        box(0.045, 0.46, 0.045, matWoodDark, 1.22 + l[0], 0.23, -1.15 + l[1]);
      });

      /* ---------- 东侧：公文包（guest-bag 热点） ---------- */

      const bagX = 1.45;
      const bagZ = 0.0;
      box(0.58, 0.36, 0.18, matBag, bagX, 0.2, bagZ, 0, 0.16, 0);
      box(0.6, 0.07, 0.2, matBagStrap, bagX, 0.37, bagZ, 0, 0.16, 0);
      box(0.36, 0.2, 0.02, matBagStrap, bagX - 0.005, 0.22, bagZ + 0.095, 0, 0.16, 0);
      /* 提手 */
      cyl(0.018, 0.018, 0.24, 8, matBagStrap, bagX, 0.44, bagZ, 0, 0.16, Math.PI / 2);
      cyl(0.018, 0.018, 0.07, 8, matBagStrap, bagX - 0.11, 0.42, bagZ + 0.02);
      cyl(0.018, 0.018, 0.07, 8, matBagStrap, bagX + 0.11, 0.42, bagZ - 0.02);
      /* 搭扣 */
      cyl(0.022, 0.022, 0.02, 10, matBrass, bagX - 0.16, 0.31, bagZ + 0.103, Math.PI / 2, 0.16, 0);
      cyl(0.022, 0.022, 0.02, 10, matBrass, bagX + 0.16, 0.31, bagZ + 0.09, Math.PI / 2, 0.16, 0);

      /* ---------- 东墙：盥洗台与铜盆（guest-basin 热点） ---------- */

      const basinX = 3.38;
      const basinZ = 0.8;
      box(0.9, 0.72, 0.96, matWood, basinX + 0.02, 0.36, basinZ);
      box(0.98, 0.08, 1.04, matWoodLight, basinX, 0.76, basinZ);
      box(0.7, 0.54, 0.04, matWoodLight, basinX - 0.43, 0.38, basinZ - 0.25);
      box(0.7, 0.54, 0.04, matWoodLight, basinX - 0.43, 0.38, basinZ + 0.25);
      cyl(0.022, 0.022, 0.05, 8, matBrass, basinX - 0.46, 0.42, basinZ - 0.02, Math.PI / 2);
      cyl(0.022, 0.022, 0.05, 8, matBrass, basinX - 0.46, 0.42, basinZ + 0.02, Math.PI / 2);
      /* 铜盆 */
      cyl(0.3, 0.25, 0.14, 20, matBasinBowl, basinX, 0.87, basinZ);
      plane(0.46, 0.46, matBasin, basinX, 0.945, basinZ, -Math.PI / 2);
      /* 铜水壶 */
      cyl(0.09, 0.12, 0.26, 14, matCopper, basinX + 0.32, 0.93, basinZ - 0.34);
      cyl(0.035, 0.05, 0.2, 10, matCopper, basinX + 0.24, 1.04, basinZ - 0.34, 0, 0, 0.8);
      cyl(0.06, 0.08, 0.05, 12, matCopper, basinX + 0.32, 1.08, basinZ - 0.34);
      /* 搭在盆沿的手帕 */
      plane(0.16, 0.3, matSheet, basinX - 0.22, 0.94, basinZ + 0.22, -Math.PI / 2, 0, 0.5);
      /* 墙上镜子 */
      box(0.05, 0.95, 0.78, matWoodDark, 3.99, 1.62, basinZ);
      plane(0.62, 0.8, new T.MeshStandardMaterial({ color: 0x66757c, roughness: 0.18, metalness: 0.86 }), 3.96, 1.62, basinZ, 0, -Math.PI / 2);
      /* 镜前小灯 */
      box(0.1, 0.16, 0.1, matBrass, 3.9, 2.22, basinZ - 0.46);
      cyl(0.07, 0.06, 0.14, 12, matLampGlow, 3.88, 2.2, basinZ - 0.46);
      const basinLight = new T.PointLight(0xffc98a, 2.8, 4.4, 2);
      basinLight.position.set(3.5, 2.1, basinZ - 0.3);
      group.add(basinLight);

      /* ---------- 西墙南段：衣架与外套（guest-coat 热点） ---------- */

      const coatX = -3.55;
      const coatZ = 1.4;
      cyl(0.04, 0.05, 1.86, 10, matWoodDark, coatX, 0.93, coatZ);
      cyl(0.26, 0.3, 0.06, 16, matWoodDark, coatX, 0.03, coatZ);
      /* 挂钩 */
      [[-0.22, 0.15], [-0.22, -0.15], [0.0, -0.24], [0.2, 0.02]].forEach(function (h) {
        cyl(0.015, 0.015, 0.2, 6, matBrass, coatX + 0.06, 1.78, coatZ + h[1], 1.1, 0, 0.5);
      });
      /* 深色外套 */
      const coatBody = new T.Mesh(new T.CylinderGeometry(0.17, 0.28, 1.12, 12), matCoat);
      coatBody.position.set(coatX + 0.02, 1.24, coatZ);
      coatBody.scale.set(0.72, 1, 1.15);
      group.add(coatBody);
      box(0.18, 0.5, 0.5, matCoat, coatX + 0.02, 1.2, coatZ);
      const collar = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 0.16, 12), matCoatDark);
      collar.position.set(coatX + 0.02, 1.78, coatZ);
      collar.scale.set(0.8, 1, 1.15);
      group.add(collar);
      /* 左边袖子 */
      cyl(0.075, 0.09, 0.66, 10, matCoat, coatX + 0.06, 1.26, coatZ - 0.28, 0.16, 0, -0.12);
      /* 外套口袋与铜扣 */
      box(0.03, 0.16, 0.2, matCoatDark, coatX + 0.16, 1.02, coatZ + 0.08);
      cyl(0.018, 0.018, 0.02, 8, matBrass, coatX + 0.17, 1.56, coatZ + 0.02, 0, 0, Math.PI / 2);
      cyl(0.018, 0.018, 0.02, 8, matBrass, coatX + 0.17, 1.38, coatZ + 0.02, 0, 0, Math.PI / 2);
      /* 帽子挂在衣架顶端 */
      cyl(0.2, 0.22, 0.03, 16, matCoatDark, coatX - 0.04, 1.86, coatZ - 0.02, 0.2, 0, 0.1);
      cyl(0.12, 0.14, 0.15, 14, matCoatDark, coatX - 0.05, 1.95, coatZ - 0.03, 0.2, 0, 0.1);
      /* 衣架旁矮柜与帽盒 */
      box(0.56, 0.5, 0.86, matWood, -3.72, 0.25, 2.5);
      box(0.6, 0.06, 0.9, matWoodLight, -3.72, 0.53, 2.5);
      cyl(0.2, 0.22, 0.24, 16, matPot, -3.72, 0.68, 2.42);
      cyl(0.21, 0.21, 0.05, 16, matSheet, -3.72, 0.82, 2.42);

      /* ---------- 南墙：房门、壁灯、挂画、小柜 ---------- */

      box(1.04, 2.16, 0.14, matWoodDark, -1.2, 1.08, 3.18);
      box(0.86, 1.98, 0.07, matWood, -1.2, 1.0, 3.12);
      box(0.56, 0.82, 0.05, matWoodLight, -1.2, 1.42, 3.09);
      box(0.56, 0.68, 0.05, matWoodLight, -1.2, 0.52, 3.09);
      cyl(0.045, 0.045, 0.06, 12, matBrass, -0.88, 1.0, 3.06, Math.PI / 2);
      /* 南墙挂画 */
      box(0.62, 0.78, 0.05, matWoodDark, 0.9, 1.72, 3.2);
      plane(0.5, 0.66, new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }), 0.9, 1.72, 3.16, 0, Math.PI);
      /* 南墙小柜与行李签 */
      box(0.9, 0.72, 0.36, matWood, 2.2, 0.36, 2.98);
      box(0.96, 0.06, 0.42, matWoodLight, 2.2, 0.75, 2.96);
      cyl(0.1, 0.13, 0.26, 12, matPot, 2.2, 0.9, 2.94);
      const vasePlant = new T.Mesh(new T.SphereGeometry(0.24, 12, 10), matPlant);
      vasePlant.position.set(2.2, 1.2, 2.92);
      vasePlant.scale.set(1.15, 0.9, 0.9);
      group.add(vasePlant);

      /* ---------- 灯光与天花 ---------- */

      group.add(new T.HemisphereLight(0x8b8070, 0x0d0906, 0.38));
      /* 天花板吊灯 */
      cyl(0.015, 0.015, 0.36, 6, matWoodDark, 0, 2.72, 0.6);
      cyl(0.22, 0.3, 0.18, 14, matBrass, 0, 2.52, 0.6);
      cyl(0.13, 0.18, 0.14, 12, matLampGlow, 0, 2.43, 0.6);
      const mainLight = new T.PointLight(0xffcc92, 3.0, 6.6, 2);
      mainLight.position.set(0, 2.38, 0.6);
      group.add(mainLight);
      /* 南墙壁灯 */
      box(0.1, 0.22, 0.08, matBrass, 1.8, 1.95, 3.16);
      cyl(0.09, 0.075, 0.18, 12, matLampGlow, 1.8, 2.02, 3.04);
      const sconce = new T.PointLight(0xffb96e, 2.4, 4.8, 2);
      sconce.position.set(1.8, 2.04, 2.88);
      group.add(sconce);

      return group;
    }
  });
})(window);
