/* 合议侦探 · 听风庄药庐 3D 场景定义 */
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
    id: 'pharmacy',
    bounds: { minX: -4.4, maxX: 4.4, minZ: -3.6, maxZ: 3.5, height: 3.2 },
    eyeHeight: 1.6,
    spawn: { x: 0.2, z: 2.4, yaw: 0, pitch: -2 },
    fog: { color: 0x241b14, density: 0.011 },
    colliders: [
      { minX: -2.7, maxX: 2.7, minZ: -3.6, maxZ: -2.9 },
      { minX: -2.6, maxX: -0.8, minZ: -1.0, maxZ: 0.0 },
      { minX: 2.1, maxX: 3.5, minZ: -1.5, maxZ: -0.1 }
    ],
    anchors: {
      'pharmacy-prescription': { x: -1.7, y: 1.05, z: 0.02 },
      'pharmacy-cabinet': { x: 0.35, y: 1.35, z: -2.82 },
      'pharmacy-furnace': { x: 2.62, y: 1.05, z: -0.02 },
      'pharmacy-herb-jars': { x: -3.3, y: 1.05, z: 0.8 },
      'pharmacy-pawn-note': { x: 1.25, y: 1.0, z: -1.7 },
      'pharmacy-to-library': { x: -2.4, y: 1.42, z: 3.28 },
      'pharmacy-to-tower': { x: 4.2, y: 1.42, z: 1.2 }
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

      /* 青砖地 */
      const floorTex = canvasTex(512, 512, function (g, w, h) {
        const r = rng(701);
        g.fillStyle = '#242a28';
        g.fillRect(0, 0, w, h);
        const n = 4;
        const s = w / n;
        for (let row = 0; row < n; row++) {
          for (let col = 0; col < n; col++) {
            const x = col * s;
            const y = row * s;
            const base = ['#3a403e', '#333a38', '#404643', '#2d3434'][Math.floor(r() * 4)];
            g.fillStyle = base;
            g.fillRect(x + 4, y + 4, s - 8, s - 8);
            for (let i = 0; i < 14; i++) {
              g.fillStyle = r() > 0.5 ? 'rgba(180,196,188,.05)' : 'rgba(0,0,0,.18)';
              g.fillRect(x + 10 + r() * (s - 36), y + 10 + r() * (s - 34), 5 + r() * 22, 2 + r() * 6);
            }
            g.strokeStyle = 'rgba(0,0,0,.65)';
            g.lineWidth = 3;
            g.strokeRect(x + 3, y + 3, s - 6, s - 6);
            g.strokeStyle = 'rgba(170,188,182,.07)';
            g.lineWidth = 1.5;
            g.strokeRect(x + 7, y + 7, s - 14, s - 14);
          }
        }
        for (let i = 0; i < 30; i++) {
          g.fillStyle = 'rgba(70,52,30,.14)';
          g.beginPath();
          g.ellipse(r() * w, r() * h, 10 + r() * 26, 6 + r() * 14, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(4, 3.4);

      /* 药庐墙面：熏黄灰泥 + 砖裙 */
      const wallTex = canvasTex(512, 256, function (g, w, h) {
        const r = rng(707);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#4e4434');
        gr.addColorStop(0.5, '#41382b');
        gr.addColorStop(0.51, '#30271d');
        gr.addColorStop(1, '#1c150e');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        /* 药烟熏痕 */
        for (let i = 0; i < 18; i++) {
          const x = r() * w;
          const rad = 30 + r() * 60;
          const g2 = g.createRadialGradient(x, h * 0.2, 4, x, h * 0.2, rad);
          g2.addColorStop(0, 'rgba(24,16,10,.24)');
          g2.addColorStop(1, 'rgba(24,16,10,0)');
          g.fillStyle = g2;
          g.fillRect(x - rad, 0, rad * 2, h);
        }
        const baseY = h * 0.51;
        g.strokeStyle = 'rgba(0,0,0,.45)';
        g.lineWidth = 1.8;
        for (let y = baseY; y <= h; y += 20) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = (Math.round((y - baseY) / 20) % 2) ? 24 : 0;
          for (let x = off; x < w; x += 48) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, Math.min(h, y + 20)); g.stroke();
          }
        }
        for (let i = 0; i < 160; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,222,170,.025)' : 'rgba(0,0,0,.1)';
          g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
        }
        g.fillStyle = 'rgba(10,8,6,.55)';
        g.fillRect(0, h - 16, w, 16);
      });
      wallTex.wrapS = T.RepeatWrapping;
      wallTex.repeat.set(3, 1);

      /* 百子药柜 */
      const cabinetTex = canvasTex(512, 384, function (g, w, h) {
        const r = rng(709);
        g.fillStyle = '#2a1a0f';
        g.fillRect(0, 0, w, h);
        const cols = 12;
        const rows = 8;
        const cw = w / cols;
        const ch = h / rows;
        const names = ['当归', '川芎', '白芍', '熟地', '甘草', '人参', '茯苓', '白术', '黄芪', '桂枝', '柴胡', '半夏', '陈皮', '枸杞', '连翘', '防风'];
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const x = col * cw + 2;
            const y = row * ch + 2;
            const tone = 0.86 + r() * 0.26;
            g.fillStyle = 'rgb(' + Math.round(98 * tone) + ',' + Math.round(64 * tone) + ',' + Math.round(36 * tone) + ')';
            g.fillRect(x, y, cw - 4, ch - 4);
            g.strokeStyle = 'rgba(16,8,4,.72)';
            g.lineWidth = 1.6;
            g.strokeRect(x, y, cw - 4, ch - 4);
            g.fillStyle = 'rgba(214,190,140,.78)';
            g.fillRect(x + 5, y + 4, cw - 14, 9);
            g.fillStyle = 'rgba(40,24,12,.86)';
            g.font = '7px serif';
            g.fillText(names[(row * cols + col) % names.length], x + 6, y + 11);
            g.strokeStyle = '#c8a050';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(x + (cw - 4) / 2, y + ch - 13, 4.5, 0, Math.PI * 2);
            g.stroke();
          }
        }
        g.fillStyle = 'rgba(22,12,6,.6)';
        for (let col = 0; col <= cols; col += 4) {
          g.fillRect(col * cw - 2, 0, 4, h);
        }
        g.fillStyle = '#3a2414';
        g.fillRect(0, 0, w, 8);
        g.fillRect(0, h - 8, w, 8);
        for (let i = 0; i < 160; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,220,170,.03)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * w, r() * h, 2 + r() * 8, 2 + r() * 5);
        }
      });

      /* 青鸾药方 */
      const prescriptionTex = canvasTex(256, 256, function (g, w, h) {
        const r = rng(719);
        g.fillStyle = '#d7c59c';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(110,72,40,.35)';
        g.lineWidth = 2;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = 'rgba(120,86,52,.28)';
        for (let y = 26; y < h - 16; y += 24) g.fillRect(18, y, w - 36, 1);
        g.fillStyle = 'rgba(44,28,16,.86)';
        g.font = 'bold 22px serif';
        g.fillText('青鸾药方', 24, 38);
        g.font = 'bold 26px serif';
        g.fillStyle = 'rgba(36,22,12,.9)';
        g.fillText('君三', w - 68, 86);
        g.fillText('臣七', w - 68, 122);
        g.fillText('佐五', w - 68, 158);
        g.fillText('使二', w - 68, 194);
        g.font = '13px serif';
        g.fillStyle = 'rgba(90,30,22,.85)';
        g.fillText('听风塔门之数', 26, 122);
        g.fillText('苏青鸾', 30, 214);
        /* 朱印 */
        g.fillStyle = 'rgba(150,36,26,.85)';
        g.fillRect(36, 168, 34, 34);
        g.fillStyle = 'rgba(230,210,170,.85)';
        g.font = 'bold 13px serif';
        g.fillText('青鸾', 42, 190);
        /* 药渍 */
        const st = g.createRadialGradient(w - 40, h - 40, 2, w - 40, h - 40, 40);
        st.addColorStop(0, 'rgba(96,66,30,.28)');
        st.addColorStop(1, 'rgba(96,66,30,0)');
        g.fillStyle = st;
        g.fillRect(w - 90, h - 90, 90, 90);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(90,64,36,.08)' : 'rgba(0,0,0,.06)';
          g.fillRect(r() * w, r() * h, 3 + r() * 9, 2 + r() * 4);
        }
      });

      /* 炉火 */
      const fireTex = canvasTex(256, 256, function (g, w, h) {
        g.fillStyle = '#2a1d15';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.5)';
        g.lineWidth = 2;
        for (let y = 0; y < h; y += 24) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          const off = (y / 24) % 2 ? 24 : 0;
          for (let x = off; x < w; x += 48) {
            g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 24); g.stroke();
          }
        }
        const glow = g.createRadialGradient(w / 2, h * 0.78, 6, w / 2, h * 0.78, 128);
        glow.addColorStop(0, 'rgba(255,150,60,.88)');
        glow.addColorStop(0.5, 'rgba(190,74,26,.5)');
        glow.addColorStop(1, 'rgba(60,22,10,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
        const flame = function (x, base, fw, fh, col) {
          g.fillStyle = col;
          g.beginPath();
          g.moveTo(x, base);
          g.bezierCurveTo(x - fw, base - fh * 0.4, x - fw * 0.4, base - fh * 0.7, x, base - fh);
          g.bezierCurveTo(x + fw * 0.4, base - fh * 0.7, x + fw, base - fh * 0.4, x, base);
          g.fill();
        };
        flame(104, 220, 30, 82, 'rgba(236,118,38,.9)');
        flame(152, 224, 28, 70, 'rgba(246,160,52,.9)');
        flame(128, 228, 36, 96, 'rgba(255,205,96,.82)');
        flame(128, 228, 18, 62, 'rgba(255,244,190,.9)');
        g.fillStyle = '#24110a';
        for (let i = 0; i < 10; i++) {
          g.beginPath();
          g.ellipse(58 + i * 15, 226 + (i % 3) * 5, 15, 7, i * 0.4, 0, Math.PI * 2);
          g.fill();
        }
      });

      /* 地火暗渠 */
      const channelTex = canvasTex(256, 128, function (g, w, h) {
        g.fillStyle = '#1a1410';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(0,0,0,.6)';
        g.lineWidth = 2;
        for (let x = 0; x < w; x += 32) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 16, h); g.stroke();
        }
        for (let y = 14; y < h; y += 26) {
          g.fillStyle = 'rgba(255,120,40,.5)';
          g.fillRect(0, y, w, 6);
          g.fillStyle = 'rgba(255,196,90,.35)';
          g.fillRect(0, y + 1, w, 2);
        }
        /* 铁栅 */
        g.fillStyle = '#1f1914';
        for (let x = 12; x < w; x += 38) {
          g.fillRect(x, 0, 8, h);
        }
      });

      /* 木门 */
      const doorTexA = canvasTex(256, 384, function (g, w, h) {
        const r = rng(727);
        g.fillStyle = '#3a2617';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#170e07';
        g.lineWidth = 6;
        g.strokeRect(6, 6, w - 12, h - 12);
        [[22, 24, 92, 150], [142, 24, 92, 150], [22, 196, 92, 162], [142, 196, 92, 162]].forEach(function (p) {
          g.fillStyle = '#48301c';
          g.fillRect(p[0], p[1], p[2], p[3]);
          g.strokeStyle = '#150d07';
          g.lineWidth = 4;
          g.strokeRect(p[0], p[1], p[2], p[3]);
          g.strokeStyle = 'rgba(130,94,54,.35)';
          g.lineWidth = 1.5;
          g.strokeRect(p[0] + 6, p[1] + 6, p[2] - 12, p[3] - 12);
        });
        g.fillStyle = '#a9853f';
        g.beginPath(); g.arc(w - 44, h * 0.5, 14, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#241a10';
        g.beginPath(); g.arc(w - 44, h * 0.5, 5, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 100; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,210,160,.03)' : 'rgba(0,0,0,.13)';
          g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 12);
        }
      });

      /* 听风塔门：鱼形凹槽 + 四轮数盘 */
      const towerDoorTex = canvasTex(256, 384, function (g, w, h) {
        const r = rng(733);
        g.fillStyle = '#33231a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#150d08';
        g.lineWidth = 8;
        g.strokeRect(6, 6, w - 12, h - 12);
        g.strokeStyle = 'rgba(150,112,62,.4)';
        g.lineWidth = 2;
        g.strokeRect(16, 16, w - 32, h - 32);
        /* 门板 */
        g.strokeStyle = 'rgba(18,10,6,.6)';
        g.lineWidth = 3;
        for (let x = 64; x < w; x += 64) {
          g.beginPath(); g.moveTo(x, 16); g.lineTo(x, h - 16); g.stroke();
        }
        /* 鱼形铜槽 */
        g.fillStyle = '#b08a46';
        g.beginPath();
        g.ellipse(w / 2, 150, 44, 21, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(w / 2 + 38, 150);
        g.lineTo(w / 2 + 70, 128);
        g.lineTo(w / 2 + 70, 172);
        g.closePath();
        g.fill();
        g.fillStyle = '#2a1c10';
        g.beginPath();
        g.ellipse(w / 2, 150, 32, 13, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#e0c078';
        g.beginPath(); g.arc(w / 2 - 20, 146, 4, 0, Math.PI * 2); g.fill();
        /* 四轮数盘 */
        for (let i = 0; i < 4; i++) {
          const cx = 48 + i * 54;
          const cy = 262;
          g.fillStyle = '#7a5c2c';
          g.beginPath(); g.arc(cx, cy, 23, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#b8934c';
          g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(50,36,14,.7)';
          g.lineWidth = 2;
          for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4;
            g.beginPath();
            g.moveTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13);
            g.lineTo(cx + Math.cos(a) * 17, cy + Math.sin(a) * 17);
            g.stroke();
          }
          g.fillStyle = '#2a1c0e';
          g.font = 'bold 14px serif';
          g.textAlign = 'center';
          g.fillText('' + (i + 1), cx, cy + 5);
        }
        g.textAlign = 'left';
        for (let i = 0; i < 120; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,220,170,.03)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 10);
        }
      });

      /* ---------- 材质 ---------- */

      const matFloor = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.8, metalness: 0.08 });
      const matWall = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
      const matCeil = new T.MeshStandardMaterial({ color: 0x2c221a, roughness: 0.95 });
      const matWood = new T.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.68, metalness: 0.08 });
      const matWoodDark = new T.MeshStandardMaterial({ color: 0x37271b, roughness: 0.76 });
      const matWoodLight = new T.MeshStandardMaterial({ color: 0x7a5633, roughness: 0.66 });
      const matBrick = new T.MeshStandardMaterial({ color: 0x684233, roughness: 0.94 });
      const matStone = new T.MeshStandardMaterial({ color: 0x6a6b64, roughness: 0.86 });
      const matStoneDark = new T.MeshStandardMaterial({ color: 0x443f38, roughness: 0.86 });
      const matGold = new T.MeshStandardMaterial({ color: 0xb18a48, roughness: 0.38, metalness: 0.82 });
      const matSteel = new T.MeshStandardMaterial({ color: 0x8d969c, roughness: 0.42, metalness: 0.76 });
      const matPaper = new T.MeshStandardMaterial({ color: 0xd8c9a6, roughness: 0.92 });
      const matCeramic = new T.MeshStandardMaterial({ color: 0x4a5a52, roughness: 0.5, metalness: 0.08 });
      const matCabinet = new T.MeshStandardMaterial({ map: cabinetTex, roughness: 0.84 });
      const matPrescription = new T.MeshStandardMaterial({ map: prescriptionTex, roughness: 0.92 });
      const matDoorA = new T.MeshStandardMaterial({ map: doorTexA, roughness: 0.74 });
      const matTowerDoor = new T.MeshStandardMaterial({ map: towerDoorTex, roughness: 0.7, metalness: 0.14 });
      const matFire = new T.MeshBasicMaterial({ map: fireTex, toneMapped: false });
      const matChannel = new T.MeshBasicMaterial({ map: channelTex, toneMapped: false });
      const matGlow = new T.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
      const matWindow = new T.MeshBasicMaterial({ color: 0x1c2b38, toneMapped: false });

      /* ---------- 房间外壳 ---------- */

      plane(8.8, 7.1, matFloor, 0, 0, -0.05, -Math.PI / 2);
      plane(8.8, 7.1, matCeil, 0, 3.2, -0.05, Math.PI / 2);
      box(8.96, 3.2, 0.16, matWall, 0, 1.6, -3.68);
      box(8.96, 3.2, 0.16, matWall, 0, 1.6, 3.58);
      box(0.16, 3.2, 7.26, matWall, -4.48, 1.6, -0.05);
      box(0.16, 3.2, 7.26, matWall, 4.48, 1.6, -0.05);

      box(8.6, 0.09, 0.08, matWoodDark, 0, 1.54, -3.58);
      box(8.6, 0.09, 0.08, matWoodDark, 0, 1.54, 3.48);
      box(0.08, 0.09, 7.06, matWoodDark, -4.38, 1.54, -0.05);
      box(0.08, 0.09, 7.06, matWoodDark, 4.38, 1.54, -0.05);
      box(8.6, 0.16, 0.07, matWoodDark, 0, 0.08, -3.58);
      box(8.6, 0.16, 0.07, matWoodDark, 0, 0.08, 3.48);

      [-2.2, -0.4, 1.4].forEach(function (z) {
        box(8.7, 0.14, 0.18, matWoodDark, 0, 3.14, z);
      });

      /* ---------- 北墙：百子药柜 ---------- */

      box(5.4, 2.72, 0.4, matWoodDark, 0, 1.36, -3.4);
      plane(5.2, 2.56, matCabinet, 0, 1.36, -3.19);
      box(5.54, 0.12, 0.5, matWood, 0, 2.78, -3.4);
      box(5.3, 0.1, 0.44, matWood, 0, 0.06, -3.38);
      /* 第三层半开的抽屉与取药签 */
      box(0.34, 0.17, 0.24, matWoodLight, 0.55, 1.02, -3.06);
      box(0.28, 0.025, 0.18, matPaper, 0.55, 1.115, -3.04, 0, 0.12);
      box(0.28, 0.02, 0.18, matPaper, 0.55, 1.14, -3.02, 0, -0.16);
      cyl(0.015, 0.015, 0.1, 6, matGold, 0.55, 1.01, -2.92, Math.PI / 2);
      /* 柜顶药罐 */
      [-2.0, -1.2, -0.4, 0.5, 1.4, 2.1].forEach(function (jx, i) {
        cyl(0.12, 0.14, 0.26 + (i % 2) * 0.08, 10, matCeramic, jx, 2.94 + (i % 2) * 0.03, -3.4);
        cyl(0.13, 0.13, 0.03, 10, matWood, jx, 3.08 + (i % 2) * 0.07, -3.4);
      });

      /* ---------- 西侧：药方案 ---------- */

      box(1.72, 0.07, 0.9, matWoodLight, -1.7, 0.86, -0.5);
      box(1.6, 0.1, 0.8, matWood, -1.7, 0.79, -0.5);
      [-2.46, -0.94].forEach(function (lx) {
        [-0.86, -0.14].forEach(function (lz) {
          box(0.09, 0.84, 0.09, matWoodDark, lx, 0.42, lz);
        });
      });
      box(1.56, 0.12, 0.06, matWoodDark, -1.7, 0.74, -0.03);
      /* 药方与药碾、药臼、药包 */
      box(0.62, 0.02, 0.48, matPaper, -1.7, 0.91, -0.42, 0, 0.08);
      plane(0.54, 0.4, matPrescription, -1.7, 0.925, -0.42, -Math.PI / 2, 0, 0.08);
      cyl(0.1, 0.13, 0.16, 14, matGold, -1.08, 0.98, -0.3);
      cyl(0.05, 0.06, 0.1, 12, matWoodDark, -1.08, 1.02, -0.3);
      cyl(0.022, 0.03, 0.3, 8, matGold, -1.04, 1.1, -0.26, 0.4, 0, 0.6);
      box(0.2, 0.1, 0.16, matPaper, -2.24, 0.94, -0.3, 0, 0.3);
      box(0.16, 0.08, 0.14, matPaper, -2.2, 1.02, -0.34, 0, -0.12);
      cyl(0.08, 0.1, 0.16, 10, matCeramic, -2.28, 0.97, -0.68);
      /* 案上小灯 */
      cyl(0.08, 0.1, 0.04, 12, matGold, -0.98, 0.95, -0.78);
      cyl(0.025, 0.03, 0.24, 8, matGold, -0.98, 1.09, -0.78);
      cyl(0.075, 0.09, 0.22, 12, matGlow, -0.98, 1.31, -0.78);
      const deskLight = new T.PointLight(0xffc17a, 8.0, 7.2, 2);
      deskLight.position.set(-0.95, 1.42, -0.6);
      group.add(deskLight);

      /* ---------- 东侧：药炉与地火渠 ---------- */

      box(1.36, 0.5, 1.36, matBrick, 2.8, 0.25, -0.8);
      cyl(0.56, 0.66, 0.95, 16, matStoneDark, 2.8, 0.95, -0.8);
      cyl(0.64, 0.58, 0.12, 16, matStone, 2.8, 1.46, -0.8);
      cyl(0.16, 0.19, 1.25, 10, matStoneDark, 2.8, 2.1, -0.98);
      /* 炉口火光 */
      box(0.6, 0.5, 0.06, matStoneDark, 2.8, 0.9, -0.26);
      plane(0.5, 0.4, matFire, 2.8, 0.9, -0.22);
      /* 炉顶药壶 */
      cyl(0.2, 0.24, 0.26, 14, matCeramic, 2.55, 1.63, -0.62);
      cyl(0.12, 0.2, 0.1, 14, matCeramic, 2.55, 1.8, -0.62);
      cyl(0.03, 0.03, 0.22, 8, matCeramic, 2.76, 1.68, -0.62, 0, 0, -0.9);
      /* 地火暗渠（炉后通向墙外） */
      plane(2.2, 0.3, matChannel, 3.3, 0.02, -1.72, -Math.PI / 2);
      box(0.1, 0.5, 0.42, matStoneDark, 4.36, 0.25, -1.72);
      plane(0.36, 0.4, matFire, 4.29, 0.25, -1.72, 0, -Math.PI / 2);
      /* 渠闸扳柄 */
      box(0.16, 0.14, 0.16, matSteel, 3.28, 0.52, -0.18);
      cyl(0.03, 0.035, 0.72, 8, matSteel, 3.28, 0.86, -0.18, 0, 0, 0.38);
      cyl(0.065, 0.065, 0.08, 10, matGold, 3.15, 1.2, -0.18);
      const fireLight = new T.PointLight(0xff8a3c, 11.0, 8.5, 2);
      fireLight.position.set(2.62, 1.0, 0.04);
      group.add(fireLight);
      const fireFill = new T.PointLight(0xffb264, 5.0, 6.5, 2);
      fireFill.position.set(2.8, 1.8, -0.5);
      group.add(fireFill);

      /* ---------- 南墙：藏书阁门 ---------- */

      box(1.5, 2.5, 0.12, matWoodDark, -2.4, 1.25, 3.56);
      plane(1.24, 2.3, matDoorA, -2.4, 1.18, 3.49, 0, Math.PI);
      box(1.7, 0.14, 0.2, matWood, -2.4, 2.56, 3.54);
      box(1.8, 0.06, 0.4, matStone, -2.4, 0.03, 3.34);

      /* ---------- 东墙：听风塔门 ---------- */

      box(0.12, 2.5, 1.5, matWoodDark, 4.46, 1.25, 1.2);
      plane(1.24, 2.3, matTowerDoor, 4.38, 1.18, 1.2, 0, -Math.PI / 2);
      box(0.2, 0.14, 1.7, matWood, 4.44, 2.56, 1.2);
      box(0.44, 0.06, 1.5, matStone, 4.3, 0.03, 1.2);
      cyl(0.09, 0.11, 0.2, 12, matGlow, 4.32, 2.1, 2.02);
      const towerLight = new T.PointLight(0xffb86e, 4.5, 6.5, 2);
      towerLight.position.set(4.05, 2.1, 2.02);
      group.add(towerLight);

      /* ---------- 西墙小窗 ---------- */

      box(0.1, 1.2, 1.0, matWoodDark, -4.44, 1.85, -1.6);
      plane(0.84, 1.04, matWindow, -4.38, 1.85, -1.6, 0, Math.PI / 2);
      box(0.14, 0.06, 1.1, matWood, -4.44, 2.48, -1.6);
      const winLight = new T.PointLight(0x9fc2e2, 4.0, 7.0, 2);
      winLight.position.set(-4.0, 1.9, -1.6);
      group.add(winLight);

      /* ---------- 灯光 ---------- */

      group.add(new T.AmbientLight(0x8a7b66, 0.45));
      group.add(new T.HemisphereLight(0xc9b592, 0x3a2e21, 1.12));
      const ceilLamp = new T.PointLight(0xffcd96, 9.0, 10.5, 2);
      ceilLamp.position.set(0, 3.0, 1.0);
      group.add(ceilLamp);
      const cabLight = new T.PointLight(0xffb870, 5.5, 8.0, 2);
      cabLight.position.set(0, 2.5, -2.3);
      group.add(cabLight);

      return group;
    }
  });
})(window);
