/* 合议侦探 · 听风庄藏书阁 3D 场景定义 */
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
    id: 'library',
    bounds: { minX: -4.6, maxX: 4.6, minZ: -3.8, maxZ: 3.6, height: 3.6 },
    eyeHeight: 1.6,
    spawn: { x: 0.8, z: 2.4, yaw: 0, pitch: -2 },
    fog: { color: 0x1f1811, density: 0.011 },
    colliders: [
      { minX: -3.7, maxX: -0.2, minZ: -3.8, maxZ: -3.1 },
      { minX: -0.65, maxX: 1.45, minZ: -0.92, maxZ: 0.12 },
      { minX: 2.8, maxX: 4.6, minZ: -2.6, maxZ: -0.85 },
      { minX: 2.3, maxX: 3.5, minZ: -3.8, maxZ: -3.35 }
    ],
    anchors: {
      'library-shelf': { x: -1.95, y: 1.5, z: -3.02 },
      'library-medbooks': { x: 0.4, y: 1.06, z: 0.16 },
      'library-ladder': { x: 3.35, y: 1.3, z: -0.8 },
      'library-cache': { x: 2.9, y: 1.4, z: -3.3 },
      'library-burnt-scrap': { x: 1.65, y: 1.0, z: 0.35 },
      'library-medcase': { x: -0.9, y: 0.82, z: 0.35 },
      'library-to-hall': { x: -2.2, y: 1.42, z: 3.42 },
      'library-to-pharmacy': { x: -4.28, y: 1.4, z: 1.1 }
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

      /* 木地板 */
      const floorTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(601);
        g.fillStyle = '#403021';
        g.fillRect(0, 0, w, h);
        const plankH = 64;
        for (let y = 0; y < h; y += plankH) {
          const tone = 0.88 + r() * 0.24;
          g.fillStyle = 'rgb(' + Math.round(62 * tone) + ',' + Math.round(44 * tone) + ',' + Math.round(28 * tone) + ')';
          g.fillRect(0, y, w, plankH - 2);
          g.fillStyle = 'rgba(10,6,4,.58)';
          g.fillRect(0, y + plankH - 2, w, 2);
          const off = (r() * 160) | 0;
          g.fillRect(off, y, 2, plankH - 2);
          g.fillRect((off + 256) % w, y, 2, plankH - 2);
          for (let i = 0; i < 9; i++) {
            g.strokeStyle = 'rgba(' + (r() > 0.5 ? '100,70,42' : '16,10,6') + ',' + (0.05 + r() * 0.1).toFixed(3) + ')';
            g.lineWidth = 1;
            const gy = y + 5 + r() * (plankH - 12);
            g.beginPath();
            g.moveTo(r() * w, gy);
            g.bezierCurveTo(r() * w, gy + r() * 4 - 2, r() * w, gy + r() * 4 - 2, r() * w, gy);
            g.stroke();
          }
        }
        for (let i = 0; i < 4; i++) {
          const gr = g.createRadialGradient(r() * w, r() * h, 8, r() * w, r() * h, 130);
          gr.addColorStop(0, 'rgba(8,5,3,.28)');
          gr.addColorStop(1, 'rgba(8,5,3,0)');
          g.fillStyle = gr;
          g.fillRect(0, 0, w, h);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(4.5, 4);

      /* 旧灰泥墙 + 木护墙 */
      const wallTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(607);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#4a4234');
        gr.addColorStop(0.52, '#3e372b');
        gr.addColorStop(0.53, '#2c1e13');
        gr.addColorStop(1, '#1a110a');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 书阁木格暗影 */
        g.strokeStyle = 'rgba(196,160,104,.07)';
        g.lineWidth = 2;
        for (let x = 0; x < w; x += 64) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.52); g.stroke();
        }
        for (let y = 0; y < h * 0.52; y += 52) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        }
        for (let i = 0; i < 220; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,230,190,.025)' : 'rgba(0,0,0,.08)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        const baseY = h * 0.53;
        g.fillStyle = '#352419';
        g.fillRect(0, baseY, w, h - baseY);
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, baseY); g.lineTo(w, baseY); g.stroke();
        for (let x = 0; x <= w; x += 128) {
          g.beginPath(); g.moveTo(x, baseY); g.lineTo(x, h); g.stroke();
        }
        for (let x = 12; x < w; x += 128) {
          g.strokeStyle = 'rgba(122,86,48,.35)';
          g.lineWidth = 2;
          g.strokeRect(x, baseY + 18, 104, h - baseY - 46);
        }
        g.fillStyle = 'rgba(12,8,5,.6)';
        g.fillRect(0, h - 22, w, 22);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(3, 1);

      /* 书脊 */
      const shelfTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(613);
        g.fillStyle = '#2c1f15';
        g.fillRect(0, 0, w, h);
        const rows = 7;
        const rowH = h / rows;
        const colors = ['#6a3a2c', '#4c3b2a', '#355044', '#7a5a34', '#583247', '#2f4354', '#8a6a3e', '#4d2a22'];
        for (let row = 0; row < rows; row++) {
          const y = row * rowH;
          g.fillStyle = '#2c1b10';
          g.fillRect(0, y + rowH - 8, w, 8);
          let x = 6;
          while (x < w - 8) {
            const bw = 10 + r() * 16;
            const bh = rowH - 14 - r() * 12;
            g.fillStyle = colors[(r() * colors.length) | 0];
            g.fillRect(x, y + rowH - 8 - bh, bw, bh);
            g.fillStyle = 'rgba(0,0,0,.28)';
            g.fillRect(x + bw - 1.5, y + rowH - 8 - bh, 1.5, bh);
            g.fillStyle = 'rgba(220,190,130,.42)';
            g.fillRect(x + 2, y + rowH - bh + 8, bw - 4, 2);
            g.fillRect(x + 2, y + rowH - 22, bw - 4, 1.5);
            if (r() > 0.55) {
              g.fillStyle = 'rgba(20,12,8,.55)';
              g.fillRect(x, y + rowH - 8 - bh, bw, bh * 0.22);
            }
            x += bw + 1;
          }
        }
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.fillRect(0, 0, 12, h);
        g.fillRect(w - 14, 0, 14, h);
      });
      shelfTex.wrapS = T.RepeatWrapping;

      /* 《医》四卷 / 《药》三卷 特写书脊 */
      const medSpinesTex = canvasTex(384, 256, function (g, w, h) {
        const r = rng(617);
        g.fillStyle = '#1c120b';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#2e1c10';
        g.fillRect(0, h - 22, w, 22);
        /* 四卷《医》：朱红函套 */
        for (let i = 0; i < 4; i++) {
          const x = 18 + i * 44;
          g.fillStyle = '#7a2a20';
          g.fillRect(x, 34, 36, 190);
          g.fillStyle = 'rgba(0,0,0,.3)';
          g.fillRect(x + 32, 34, 4, 190);
          g.fillStyle = '#e6c884';
          g.fillRect(x + 6, 44, 24, 52);
          g.fillStyle = '#3a1a12';
          g.font = 'bold 20px serif';
          g.textAlign = 'center';
          g.fillText('医', x + 18, 78);
          g.fillStyle = 'rgba(230,200,130,.8)';
          g.font = 'bold 15px serif';
          g.fillText(['一', '二', '三', '四'][i], x + 18, 200);
        }
        /* 三卷《药》：黛青函套 */
        for (let i = 0; i < 3; i++) {
          const x = 200 + i * 54;
          g.fillStyle = '#2f4c42';
          g.fillRect(x, 24, 44, 200);
          g.fillStyle = 'rgba(0,0,0,.3)';
          g.fillRect(x + 39, 24, 5, 200);
          g.fillStyle = '#e6c884';
          g.fillRect(x + 7, 38, 30, 62);
          g.fillStyle = '#1d2f28';
          g.font = 'bold 24px serif';
          g.textAlign = 'center';
          g.fillText('药', x + 22, 78);
          g.fillStyle = 'rgba(230,200,130,.8)';
          g.font = 'bold 16px serif';
          g.fillText(['上', '中', '下'][i], x + 22, 200);
        }
        g.textAlign = 'left';
        for (let i = 0; i < 90; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,220,170,.03)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * w, r() * h, 2 + r() * 6, 3 + r() * 10);
        }
      });

      /* 长案摊开的《针》《脉》 */
      const tableBookTex = canvasTex(384, 256, function (g, w, h) {
        const r = rng(619);
        g.fillStyle = '#dccca6';
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(120,88,56,.35)';
        for (let x = 20; x < w - 20; x += 28) g.fillRect(x, 20, 1.5, h - 40);
        g.strokeStyle = 'rgba(44,28,16,.75)';
        g.lineWidth = 2;
        const r2 = rng(623);
        for (let x = 28; x < w - 24; x += 28) {
          for (let y = 34; y < h - 30; y += 22) {
            if (r2() < 0.7) {
              g.beginPath();
              g.moveTo(x, y);
              g.lineTo(x + 10 + r2() * 8, y + 2);
              g.stroke();
            }
          }
        }
        g.strokeStyle = 'rgba(50,34,20,.7)';
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        g.fillStyle = 'rgba(34,22,12,.9)';
        g.font = 'bold 46px serif';
        g.textAlign = 'center';
        g.fillText('针', w * 0.26, 74);
        g.fillText('脉', w * 0.76, 74);
        g.font = '15px serif';
        g.fillStyle = 'rgba(120,36,26,.85)';
        g.fillText('先医药，后针脉', w / 2, h - 26);
        g.textAlign = 'left';
        for (let i = 0; i < 60; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(90,64,36,.08)' : 'rgba(0,0,0,.06)';
          g.fillRect(r() * w, r() * h, 3 + r() * 10, 2 + r() * 5);
        }
      });

      /* 借阅簿 */
      const borrowTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(631);
        g.fillStyle = '#d9c9a5';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(120,90,60,.35)';
        g.lineWidth = 1.5;
        for (let y = 34; y < h - 16; y += 22) {
          g.beginPath(); g.moveTo(16, y); g.lineTo(w - 16, y); g.stroke();
        }
        g.strokeStyle = 'rgba(44,28,16,.7)';
        g.lineWidth = 2;
        const lines = ['三日前 叶知秋借《偷天换日》抄本', '未填归还日期', '庄主亲笔：抄本已归', '真本另藏书阁密匣 非玉鱼符不开'];
        g.fillStyle = 'rgba(40,26,14,.86)';
        g.font = '15px serif';
        lines.forEach(function (s, i) {
          g.fillText(s, 18, 44 + i * 44);
        });
        g.fillStyle = 'rgba(140,40,26,.8)';
        g.fillRect(178, 194, 44, 22);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = 'rgba(90,64,36,.08)';
          g.fillRect(r() * w, r() * h, 3 + r() * 10, 2 + r() * 4);
        }
      });

      /* 书阁暗匣 */
      const cacheTex = canvasTex(256, 320, function (g, w, h) {
        g.fillStyle = '#3b2817';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1a0f08';
        g.lineWidth = 8;
        g.strokeRect(6, 6, w - 12, h - 12);
        g.strokeStyle = 'rgba(130,92,52,.45)';
        g.lineWidth = 2;
        g.strokeRect(16, 16, w - 32, h - 32);
        /* 木板拼缝 */
        g.strokeStyle = 'rgba(20,12,6,.55)';
        g.lineWidth = 3;
        for (let x = 64; x < w; x += 64) {
          g.beginPath(); g.moveTo(x, 12); g.lineTo(x, h - 12); g.stroke();
        }
        /* 鱼形铜槽 */
        g.fillStyle = '#b08a46';
        g.beginPath();
        g.ellipse(w / 2, h * 0.56, 46, 22, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(w / 2 + 40, h * 0.56);
        g.lineTo(w / 2 + 74, h * 0.56 - 22);
        g.lineTo(w / 2 + 74, h * 0.56 + 22);
        g.closePath();
        g.fill();
        g.fillStyle = '#2a1c10';
        g.beginPath();
        g.ellipse(w / 2, h * 0.56, 34, 14, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#e0c078';
        g.beginPath(); g.arc(w / 2 - 22, h * 0.56 - 4, 4, 0, Math.PI * 2); g.fill();
        /* 铜环 */
        g.strokeStyle = '#c09a52';
        g.lineWidth = 6;
        g.beginPath(); g.arc(w / 2, h * 0.2, 18, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(0,0,0,.25)';
        g.fillRect(0, h - 30, w, 30);
      });

      /* 木门 */
      function doorTex(seed) {
        return canvasTex(256, 384, function (g, w, h) {
          const r = rng(seed);
          g.fillStyle = '#3b2616';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#170e07';
          g.lineWidth = 6;
          g.strokeRect(6, 6, w - 12, h - 12);
          const panels = [[22, 24, 92, 150], [142, 24, 92, 150], [22, 196, 92, 162], [142, 196, 92, 162]];
          panels.forEach(function (p) {
            g.fillStyle = '#48301c';
            g.fillRect(p[0], p[1], p[2], p[3]);
            g.strokeStyle = '#150d07';
            g.lineWidth = 4;
            g.strokeRect(p[0], p[1], p[2], p[3]);
            g.strokeStyle = 'rgba(130,94,54,.35)';
            g.lineWidth = 1.5;
            g.strokeRect(p[0] + 6, p[1] + 6, p[2] - 12, p[3] - 12);
          });
          /* 铜锁 */
          g.fillStyle = '#a9853f';
          g.beginPath(); g.arc(w - 44, h * 0.52, 15, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#241a10';
          g.beginPath(); g.arc(w - 44, h * 0.52, 5, 0, Math.PI * 2); g.fill();
          g.fillRect(w - 46, h * 0.52, 4, 16);
          for (let i = 0; i < 120; i++) {
            g.fillStyle = r() > 0.5 ? 'rgba(255,210,160,.03)' : 'rgba(0,0,0,.13)';
            g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 12);
          }
        });
      }
      const doorTexA = doorTex(641);
      const doorTexB = doorTex(643);

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.08 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x2b221a, roughness: 0.95 });
      const matWood = new T.MeshStandardMaterial({ color: 0x5a3c24, roughness: 0.66, metalness: 0.1 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x39281b, roughness: 0.76 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x7c5834, roughness: 0.66 });
      const matGold = new T.MeshStandardMaterial({ color: 0xb18a48, roughness: 0.38, metalness: 0.82 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.4, metalness: 0.78 });
      const matStone = new T.MeshStandardMaterial({ color: 0x5c615e, roughness: 0.88 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd8c9a6, roughness: 0.92 });
      const matShelf = new T.MeshStandardMaterial({ map: shelfTex, roughness: 0.92 });
      const matMedSpines = new T.MeshStandardMaterial({ map: medSpinesTex, roughness: 0.9 });
      const matTableBook = new T.MeshStandardMaterial({ map: tableBookTex, roughness: 0.92 });
      const matBorrow = new T.MeshStandardMaterial({ map: borrowTex, roughness: 0.92 });
      const matCache = new T.MeshStandardMaterial({ map: cacheTex, roughness: 0.78 });
      const matDoorA = new T.MeshStandardMaterial({ map: doorTexA, roughness: 0.72 });
      const matDoorB = new T.MeshStandardMaterial({ map: doorTexB, roughness: 0.72 });
      const matGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matFlame = new T.MeshBasicMaterial({ color: 0xffb45a, toneMapped: false });

      /* ---------- 房间外壳 ---------- */

      plane(9.2, 7.4, matFloor, 0, 0, -0.1, -Math.PI / 2);
      plane(9.2, 7.4, matCeil, 0, 3.6, -0.1, Math.PI / 2);
      box(9.36, 3.6, 0.16, matWall, 0, 1.8, -3.88);
      box(9.36, 3.6, 0.16, matWall, 0, 1.8, 3.68);
      box(0.16, 3.6, 7.56, matWall, -4.68, 1.8, -0.1);
      box(0.16, 3.6, 7.56, matWall, 4.68, 1.8, -0.1);

      box(9.0, 0.09, 0.08, matWoodDark, 0, 1.72, -3.78);
      box(9.0, 0.09, 0.08, matWoodDark, 0, 1.72, 3.58);
      box(0.08, 0.09, 7.36, matWoodDark, -4.58, 1.72, -0.1);
      box(0.08, 0.09, 7.36, matWoodDark, 4.58, 1.72, -0.1);
      box(9.0, 0.16, 0.07, matWoodDark, 0, 0.08, -3.78);
      box(9.0, 0.16, 0.07, matWoodDark, 0, 0.08, 3.58);

      [-2.5, -0.7, 1.1, 2.7].forEach(function (z) {
        box(9.1, 0.16, 0.2, matWoodDark, 0, 3.52, z);
      });

      /* ---------- 北侧：高书架（药典书架） ---------- */

      box(3.5, 3.24, 0.36, matWoodDark, -1.95, 1.62, -3.6);
      plane(3.3, 3.02, matShelf, -1.95, 1.64, -3.41);
      for (let i = 0; i < 7; i++) {
        box(3.34, 0.055, 0.12, matWood, -1.95, 0.24 + i * 0.44, -3.38);
      }
      box(0.12, 3.3, 0.46, matWood, -3.66, 1.65, -3.6);
      box(0.12, 3.3, 0.46, matWood, -0.24, 1.65, -3.6);
      box(3.76, 0.14, 0.52, matWoodDark, -1.95, 3.28, -3.58);
      box(3.5, 0.1, 0.1, matWood, -1.95, 0.08, -3.36);
      /* 《医》《药》特写书脊 */
      box(1.2, 0.9, 0.04, matWoodDark, -1.95, 1.32, -3.4);
      plane(1.12, 0.82, matMedSpines, -1.95, 1.32, -3.37);
      /* 书架旁的书堆 */
      box(0.34, 0.08, 0.26, matPaper, -0.62, 0.05, -2.9, 0, 0.2);
      box(0.3, 0.07, 0.22, matWood, -0.6, 0.12, -2.9, 0, -0.1);

      /* ---------- 东壁：书阁暗匣 ---------- */

      box(1.12, 1.52, 0.3, matWoodDark, 2.9, 1.52, -3.62);
      plane(0.92, 1.24, matCache, 2.9, 1.48, -3.45);
      box(1.24, 0.12, 0.42, matWood, 2.9, 2.32, -3.58);
      box(1.24, 0.1, 0.42, matWood, 2.9, 0.72, -3.58);
      cyl(0.025, 0.025, 0.06, 8, matGold, 2.9, 1.86, -3.42, Math.PI / 2);

      /* ---------- 中央：医案长案 ---------- */

      box(2.1, 0.08, 1.0, matWoodLight, 0.4, 0.88, -0.4);
      box(1.96, 0.08, 0.88, matWood, 0.4, 0.8, -0.4);
      [-0.55, 1.35].forEach(function (lx) {
        [-0.78, -0.02].forEach(function (lz) {
          box(0.1, 0.84, 0.1, matWoodDark, lx, 0.42, lz);
        });
      });
      box(1.9, 0.12, 0.06, matWoodDark, 0.4, 0.74, 0.06);
      /* 摊开的《针》《脉》 */
      plane(1.0, 0.64, matTableBook, 0.22, 0.925, -0.44, -Math.PI / 2, 0, 0.06);
      box(1.08, 0.02, 0.7, matPaper, 0.22, 0.905, -0.44, 0, 0.06);
      /* 研药铜臼与药杵 */
      cyl(0.1, 0.13, 0.16, 14, matGold, 1.08, 0.98, -0.62);
      cyl(0.05, 0.065, 0.1, 12, matWoodDark, 1.08, 1.02, -0.62);
      cyl(0.022, 0.03, 0.3, 8, matGold, 1.12, 1.1, -0.58, 0.4, 0, 0.6);
      /* 案角批注纸与砚台 */
      box(0.26, 0.01, 0.2, matPaper, 1.16, 0.915, -0.06, 0, -0.2);
      cyl(0.06, 0.08, 0.05, 10, matWoodDark, -0.18, 0.93, -0.52);
      cyl(0.02, 0.02, 0.22, 6, matWoodDark, -0.14, 0.96, -0.42, 0.4, 0, 0.8);
      /* 桌上小灯 */
      cyl(0.08, 0.1, 0.04, 12, matGold, -0.35, 0.94, -0.1);
      cyl(0.025, 0.03, 0.24, 8, matGold, -0.35, 1.08, -0.1);
      cyl(0.075, 0.09, 0.22, 12, matGlow, -0.35, 1.3, -0.1);
      const deskLight = new T.PointLight(0xffc17a, 8.5, 7.5, 2);
      deskLight.position.set(-0.25, 1.42, -0.05);
      group.add(deskLight);

      /* ---------- 东侧：书架、木梯与借阅案 ---------- */

      box(0.36, 3.3, 1.9, matWoodDark, 4.42, 1.65, -1.8);
      plane(1.7, 3.0, matShelf, 4.23, 1.66, -1.8, 0, -Math.PI / 2);
      for (let i = 0; i < 7; i++) {
        box(0.12, 0.055, 1.72, matWood, 4.2, 0.24 + i * 0.44, -1.8);
      }
      box(0.46, 0.12, 2.02, matWood, 4.4, 3.34, -1.8);

      /* 木梯（斜靠东书架） */
      function ladderRail(z) {
        box(0.06, 2.9, 0.06, matWoodLight, 3.68, 1.42, z, 0, 0, -0.32);
      }
      ladderRail(-2.14);
      ladderRail(-1.76);
      for (let k = 0; k < 7; k++) {
        const t = 0.1 + k * 0.14;
        box(0.07, 0.05, 0.42, matWoodLight, 3.23 + 0.91 * t, 2.82 * t, -1.95, 0, 0, -0.32);
      }

      /* 借阅案与借阅簿 */
      box(0.72, 0.08, 0.5, matWoodLight, 3.35, 0.94, -1.05);
      box(0.62, 0.9, 0.4, matWood, 3.35, 0.47, -1.05);
      box(0.5, 0.06, 0.4, matWoodDark, 3.35, 0.9, -1.05);
      plane(0.52, 0.36, matBorrow, 3.35, 0.99, -1.03, -Math.PI / 2, 0, 0.08);
      box(0.05, 0.3, 0.05, matWoodDark, 3.02, 1.08, -1.28);
      cyl(0.07, 0.085, 0.18, 12, matGlow, 3.02, 1.3, -1.28);
      const readLight = new T.PointLight(0xffbf76, 5.5, 6.5, 2);
      readLight.position.set(3.05, 1.35, -1.15);
      group.add(readLight);

      /* ---------- 南墙：万剑厅门 ---------- */

      box(1.5, 2.6, 0.12, matWoodDark, -2.2, 1.3, 3.72);
      plane(1.24, 2.38, matDoorA, -2.2, 1.22, 3.64, 0, Math.PI);
      box(1.7, 0.14, 0.2, matWood, -2.2, 2.66, 3.7);
      box(1.8, 0.08, 0.5, matStone, -2.2, 0.04, 3.5);

      /* ---------- 西墙：药庐门 ---------- */

      box(0.12, 2.6, 1.5, matWoodDark, -4.6, 1.3, 1.1);
      plane(1.24, 2.38, matDoorB, -4.52, 1.22, 1.1, 0, Math.PI / 2);
      box(0.2, 0.14, 1.7, matWood, -4.58, 2.66, 1.1);
      box(0.44, 0.06, 1.5, matStone, -4.46, 0.03, 1.1);
      /* 门旁壁灯 */
      cyl(0.085, 0.105, 0.2, 12, matGlow, -4.5, 2.05, 2.05);
      const doorLight = new T.PointLight(0xffb86e, 4.5, 6.5, 2);
      doorLight.position.set(-4.2, 2.05, 2.05);
      group.add(doorLight);

      /* ---------- 灯光 ---------- */

      group.add(new T.AmbientLight(0x8a7c66, 0.45));
      group.add(new T.HemisphereLight(0xcbb68e, 0x3a2e22, 1.15));
      const ceilLamp = new T.PointLight(0xffcd96, 9.5, 11.0, 2);
      ceilLamp.position.set(0, 3.15, 1.1);
      group.add(ceilLamp);
      const shelfLight = new T.PointLight(0xffb870, 5.5, 7.0, 2);
      shelfLight.position.set(-1.95, 2.5, -2.5);
      group.add(shelfLight);
      const cacheLight = new T.PointLight(0xffb870, 4.5, 6.0, 2);
      cacheLight.position.set(2.9, 2.0, -2.9);
      group.add(cacheLight);

      return group;
    }
  });
})(window);
