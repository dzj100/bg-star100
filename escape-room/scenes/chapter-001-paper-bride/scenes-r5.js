/**
 * scenes-r5.js — R5 喜堂·冥婚洞房 程序化场景（终章）
 * 纯静态：全部贴图 Canvas 现场绘制；只注册 window.ES_SCENES.r5。
 * 注册对象：o_r5_bride / o_r5_luchengzong / o_r5_corners / o_r5_weddingbook / o_r5_brazier
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  SCENES.r5 = {
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 6 },
    spawn: { x: 0, z: 4.2, face: Math.PI },
    exit: null,
    colliders: [
      { x: 0, z: -3.9, w: 1.5, d: 1.1 },      // 太师椅·纸新娘
      { x: 0, z: -1.9, w: 2.3, d: 0.85 },     // 供桌
      { x: -4.85, z: -1.6, w: 2.0, d: 1.3 },  // 病榻
      { x: -3.0, z: -0.8, r: 0.3 },           // 四角纸替
      { x: 3.0, z: -0.8, r: 0.3 },
      { x: -3.0, z: 1.8, r: 0.3 },
      { x: 3.0, z: 1.8, r: 0.3 },
      { x: 0, z: 2.0, r: 0.5 },               // 火盆
      { x: -6.1, z: -5.0, r: 0.3 },           // 角柱
      { x: 6.1, z: -5.0, r: 0.3 },
      { x: -6.1, z: 5.05, r: 0.3 },
      { x: 6.1, z: 5.05, r: 0.3 }
    ],

    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var PI = Math.PI;
      var rnd = Math.random;

      function box(parent, w, h, d, mat, x, y, z, ry) {
        var m = K.box(w, h, d, mat);
        m.position.set(x || 0, y || 0, z || 0);
        if (ry) m.rotation.y = ry;
        if (parent) parent.add(m);
        return m;
      }
      function plane(parent, w, h, mat, x, y, z, ry) {
        var m = K.plane(w, h, mat);
        m.position.set(x || 0, y || 0, z || 0);
        if (ry) m.rotation.y = ry;
        if (parent) parent.add(m);
        return m;
      }

      /* ================= 贴图（全部 r5_ 前缀） ================= */

      var wallTex = K.tex('r5_wall_red', 256, 256, function (c, w, h) {
        c.fillStyle = '#470d0b'; c.fillRect(0, 0, w, h);
        for (var x = 0; x < w; x += 64) {
          var g = c.createLinearGradient(x, 0, x + 64, 0);
          g.addColorStop(0, 'rgba(0,0,0,0.34)');
          g.addColorStop(0.5, 'rgba(140,32,24,0.26)');
          g.addColorStop(1, 'rgba(0,0,0,0.34)');
          c.fillStyle = g; c.fillRect(x, 0, 64, h);
        }
        c.strokeStyle = 'rgba(216,172,80,0.13)'; c.lineWidth = 1.5;
        for (var i = -h; i < w + h; i += 32) {
          c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke();
          c.beginPath(); c.moveTo(i, h); c.lineTo(i + h, 0); c.stroke();
        }
        c.fillStyle = 'rgba(216,172,80,0.12)';
        for (var my = 32; my < h; my += 64) {
          for (var mx = 32; mx < w; mx += 64) { c.beginPath(); c.arc(mx, my, 5, 0, PI * 2); c.fill(); }
        }
        for (var s = 0; s < 140; s++) {
          c.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.14).toFixed(3) + ')';
          c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 8, 1 + rnd() * 3);
        }
        var bg = c.createLinearGradient(0, h - 70, 0, h);
        bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, 'rgba(0,0,0,0.55)');
        c.fillStyle = bg; c.fillRect(0, h - 70, w, 70);
      }, { repeat: [4, 1] });

      var floorTex = K.tex('r5_floor_dark', 256, 256, function (c, w, h) {
        c.fillStyle = '#1f1714'; c.fillRect(0, 0, w, h);
        var n = 4, s = w / n;
        for (var y = 0; y < n; y++) {
          for (var x = 0; x < n; x++) {
            var v = 42 + Math.floor(rnd() * 16);
            c.fillStyle = 'rgb(' + (v + 10) + ',' + (v + 2) + ',' + (v - 2) + ')';
            c.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
            c.strokeStyle = 'rgba(8,5,4,0.6)'; c.lineWidth = 2;
            c.strokeRect(x * s + 2, y * s + 2, s - 4, s - 4);
            c.strokeStyle = 'rgba(130,44,32,0.14)'; c.lineWidth = 1;
            c.beginPath();
            c.moveTo(x * s + 8, y * s + 10 + rnd() * 30);
            c.lineTo(x * s + s - 10, y * s + 8 + rnd() * 44);
            c.stroke();
          }
        }
        for (var i = 0; i < 200; i++) {
          c.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.15).toFixed(3) + ')';
          c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 6, 1 + rnd() * 3);
        }
      }, { repeat: [6, 5] });

      var carpetTex = K.tex('r5_carpet', 256, 256, function (c, w, h) {
        c.fillStyle = '#6b1210'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 320; i++) {
          c.fillStyle = 'rgba(170,44,32,' + (rnd() * 0.08).toFixed(3) + ')';
          c.fillRect(rnd() * w, rnd() * h, 4, 1);
        }
        c.fillStyle = '#c9a24a'; c.fillRect(4, 0, 8, h); c.fillRect(w - 12, 0, 8, h);
        c.fillStyle = 'rgba(201,162,74,0.55)'; c.fillRect(17, 0, 3, h); c.fillRect(w - 20, 0, 3, h);
        c.strokeStyle = 'rgba(214,170,80,0.5)'; c.lineWidth = 5;
        c.beginPath(); c.arc(w / 2, h / 2, 62, 0, PI * 2); c.stroke();
        c.strokeStyle = 'rgba(214,170,80,0.28)'; c.lineWidth = 2;
        c.beginPath(); c.arc(w / 2, h / 2, 80, 0, PI * 2); c.stroke();
        c.fillStyle = 'rgba(226,186,96,0.5)';
        c.font = '700 84px "SimSun","Songti SC",serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('囍', w / 2, h / 2 + 4);
        c.fillStyle = 'rgba(214,170,80,0.45)';
        [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]].forEach(function (p) {
          c.beginPath(); c.arc(p[0], p[1], 5, 0, PI * 2); c.fill();
        });
      }, { repeat: [2, 6] });

      var curtainTex = K.tex('r5_curtain', 128, 256, function (c, w, h) {
        c.fillStyle = '#7c1412'; c.fillRect(0, 0, w, h);
        for (var x = 0; x < w; x += 16) {
          var g = c.createLinearGradient(x, 0, x + 16, 0);
          g.addColorStop(0, 'rgba(0,0,0,0.42)');
          g.addColorStop(0.45, 'rgba(214,74,54,0.2)');
          g.addColorStop(0.7, 'rgba(0,0,0,0.1)');
          g.addColorStop(1, 'rgba(0,0,0,0.42)');
          c.fillStyle = g; c.fillRect(x, 0, 16, h);
        }
        c.fillStyle = '#c9a24a'; c.fillRect(0, h - 14, w, 6);
        c.fillStyle = 'rgba(201,162,74,0.5)'; c.fillRect(0, h - 24, w, 2);
        var tg = c.createLinearGradient(0, 0, 0, 44);
        tg.addColorStop(0, 'rgba(0,0,0,0.55)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = tg; c.fillRect(0, 0, w, 44);
      });

      var dressTex = K.tex('r5_dress', 128, 128, function (c, w, h) {
        c.fillStyle = '#a0171a'; c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(232,190,96,0.5)'; c.lineWidth = 2;
        for (var i = 0; i < 16; i++) {
          var cx = (i * 37) % w, cy = (i * 53) % h;
          c.beginPath(); c.arc(cx, cy, 8 + (i % 3) * 3, 0.3, PI * 1.5); c.stroke();
          c.beginPath(); c.arc(cx + 7, cy + 5, 5, 0, PI * 1.2); c.stroke();
        }
        c.fillStyle = '#d8b04e'; c.fillRect(0, h - 12, w, 6);
        c.fillStyle = 'rgba(216,176,78,0.5)'; c.fillRect(0, h - 20, w, 2);
      }, { repeat: [3, 1] });

      var veilTex = K.tex('r5_veil', 128, 128, function (c, w, h) {
        c.fillStyle = '#9c1518'; c.fillRect(0, 0, w, h);
        for (var x = 0; x < w; x += 12) {
          c.fillStyle = 'rgba(0,0,0,' + (x % 24 === 0 ? 0.2 : 0.07) + ')';
          c.fillRect(x, 0, 4, h);
        }
        c.fillStyle = '#d8b04e'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 12, w, 6);
        c.fillStyle = 'rgba(236,196,100,0.88)';
        c.font = '700 46px "SimSun","Songti SC",serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('囍', w / 2, h * 0.42);
        c.fillStyle = 'rgba(232,190,96,0.6)';
        for (var i = 0; i < w; i += 16) { c.beginPath(); c.arc(i + 8, h - 26, 2.5, 0, PI * 2); c.fill(); }
      });

      var xiTex = K.tex('r5_xi_gold', 256, 256, function (c, w, h) {
        c.clearRect(0, 0, w, h);
        var g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#ffe9a6'); g.addColorStop(0.5, '#e2b451'); g.addColorStop(1, '#a8782a');
        c.font = '700 212px "SimSun","Songti SC",serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(18,4,2,0.6)'; c.fillText('囍', w / 2 + 4, h / 2 + 9);
        c.fillStyle = g; c.fillText('囍', w / 2, h / 2 + 2);
      });

      var hunyueTex = K.tex('r5_hunyue', 512, 320, function (c, w, h) {
        c.fillStyle = '#8e1a14'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 280; i++) {
          c.fillStyle = 'rgba(214,96,64,' + (rnd() * 0.08).toFixed(3) + ')';
          c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 10, 1);
        }
        c.strokeStyle = '#d8b04e'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
        c.strokeStyle = 'rgba(216,176,78,0.55)'; c.lineWidth = 2; c.strokeRect(24, 24, w - 48, h - 48);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#f0d27a';
        c.font = '700 36px "KaiTi","STKaiti",serif'; c.fillText('婚  书', w / 2, 66);
        c.font = '700 46px "KaiTi","STKaiti",serif'; c.fillText('新郎  卢承宗', w / 2, 158);
        c.fillStyle = '#ffd98a';
        c.font = '700 48px "KaiTi","STKaiti",serif';
        c.fillText('新娘', 138, 236);
        c.fillText('苏阿绫', 350, 236);
      });

      var inkTex = K.tex('r5_inkblot', 128, 64, function (c, w, h) {
        c.clearRect(0, 0, w, h);
        var blobs = [[30, 34, 22], [52, 28, 24], [76, 34, 24], [98, 30, 20], [64, 40, 26], [44, 40, 18], [88, 42, 20]];
        for (var i = 0; i < blobs.length; i++) {
          var b = blobs[i];
          var g = c.createRadialGradient(b[0], b[1], 2, b[0], b[1], b[2]);
          g.addColorStop(0, 'rgba(156,14,10,0.97)');
          g.addColorStop(0.68, 'rgba(112,8,6,0.92)');
          g.addColorStop(1, 'rgba(88,6,4,0)');
          c.fillStyle = g; c.beginPath(); c.arc(b[0], b[1], b[2], 0, PI * 2); c.fill();
        }
        c.strokeStyle = 'rgba(122,10,8,0.9)'; c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(16, 30); c.bezierCurveTo(44, 18, 84, 44, 114, 30); c.stroke();
        c.fillStyle = 'rgba(110,8,6,0.8)';
        c.beginPath(); c.moveTo(64, 44); c.lineTo(70, 62); c.lineTo(60, 62); c.closePath(); c.fill();
      });

      var jossTex = K.tex('r5_joss_paper', 64, 64, function (c, w, h) {
        c.fillStyle = '#d8c078'; c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(120,70,20,0.6)'; c.lineWidth = 2; c.strokeRect(4, 4, w - 8, h - 8);
        c.fillStyle = '#ead9a0'; c.fillRect(w / 2 - 10, h / 2 - 10, 20, 20);
        c.strokeStyle = 'rgba(120,70,20,0.85)'; c.strokeRect(w / 2 - 10, h / 2 - 10, 20, 20);
        c.fillStyle = 'rgba(160,30,20,0.55)';
        c.font = '700 18px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('冥', w / 2, 14);
      });

      var sickFaceTex = K.tex('r5_sick_face', 128, 128, function (c, w, h) {
        c.fillStyle = '#cdc9bd'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 80; i++) {
          c.fillStyle = 'rgba(90,100,112,' + (rnd() * 0.12).toFixed(3) + ')';
          c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 8, 1 + rnd() * 4);
        }
        c.strokeStyle = 'rgba(40,30,32,0.85)'; c.lineWidth = 3; c.lineCap = 'round';
        c.beginPath(); c.moveTo(w * 0.22, h * 0.48); c.quadraticCurveTo(w * 0.3, h * 0.53, w * 0.38, h * 0.48); c.stroke();
        c.beginPath(); c.moveTo(w * 0.62, h * 0.48); c.quadraticCurveTo(w * 0.7, h * 0.53, w * 0.78, h * 0.48); c.stroke();
        c.strokeStyle = 'rgba(64,66,80,0.5)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(w * 0.2, h * 0.4); c.lineTo(w * 0.38, h * 0.42); c.stroke();
        c.beginPath(); c.moveTo(w * 0.62, h * 0.42); c.lineTo(w * 0.8, h * 0.4); c.stroke();
        c.fillStyle = 'rgba(72,62,86,0.85)';
        c.beginPath(); c.ellipse(w * 0.5, h * 0.72, w * 0.065, h * 0.026, 0, 0, PI * 2); c.fill();
      });

      var lacquerTex = K.tex('r5_lacquer', 128, 128, function (c, w, h) {
        c.fillStyle = '#6a1713'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 22; i++) {
          c.strokeStyle = 'rgba(24,4,3,' + (0.18 + rnd() * 0.25).toFixed(2) + ')';
          c.lineWidth = 1 + rnd() * 2;
          var y = rnd() * h;
          c.beginPath(); c.moveTo(0, y);
          c.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 8, w * 0.7, y + (rnd() - 0.5) * 8, w, y);
          c.stroke();
        }
        var g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,180,120,0.1)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });

      var bronzeTex = K.tex('r5_bronze', 128, 128, function (c, w, h) {
        c.fillStyle = '#6e5220'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 180; i++) {
          c.fillStyle = 'rgba(' + (40 + Math.floor(rnd() * 110)) + ',' + (110 + Math.floor(rnd() * 60)) + ',' + (60 + Math.floor(rnd() * 30)) + ',' + (rnd() * 0.16).toFixed(2) + ')';
          c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 10, 2 + rnd() * 6);
        }
        c.strokeStyle = 'rgba(232,192,112,0.35)'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
      });

      /* ================= 材质 ================= */

      var wallMat = K.std(0xffffff, { map: wallTex, roughness: 0.92, emissive: 0x1a0504, emissiveIntensity: 0.35 });
      var floorMat = K.std(0xffffff, { map: floorTex, roughness: 0.95 });
      var carpetMat = K.std(0xffffff, { map: carpetTex, roughness: 0.95 });
      var curtainMat = K.std(0xffffff, { map: curtainTex, roughness: 0.9, emissive: 0x200605, emissiveIntensity: 0.4, side: T.DoubleSide });
      var darkWood = K.std(0x2a1d15, { map: K.texLib.wood(), roughness: 0.85 });
      var lacquerMat = K.std(0xffffff, { map: lacquerTex, roughness: 0.62 });
      var goldMat = K.std(0xd9b24a, { metalness: 0.55, roughness: 0.4, emissive: 0x3a2a08, emissiveIntensity: 0.5 });
      var bronzeMat = K.std(0xffffff, { map: bronzeTex, metalness: 0.55, roughness: 0.5, emissive: 0x241606, emissiveIntensity: 0.35 });
      var bronzeDark = K.std(0x8a6a34, { metalness: 0.5, roughness: 0.55, emissive: 0x1a1004, emissiveIntensity: 0.3 });
      var redClothMat = K.std(0x9c1f19, { map: K.texLib.redPaper(), roughness: 0.9, emissive: 0x260605, emissiveIntensity: 0.45 });
      var dressMat = K.std(0xffffff, { map: dressTex, roughness: 0.8, emissive: 0x2c0605, emissiveIntensity: 0.4 });
      var veilMat = K.std(0xffffff, { map: veilTex, roughness: 0.82, emissive: 0x2c0605, emissiveIntensity: 0.42 });
      var xiMat = K.std(0xffffff, { map: xiTex, transparent: true, opacity: 1, roughness: 0.6, emissive: 0x3a2a08, emissiveIntensity: 0.55, side: T.DoubleSide });
      var ashMat = K.std(0x2b2724, { roughness: 0.98 });
      var stickMat = K.std(0x6a3220, { roughness: 0.9 });
      var jossMat = K.std(0xffffff, { map: jossTex, roughness: 0.95, emissive: 0x1e1608, emissiveIntensity: 0.3, side: T.DoubleSide });
      var mattressMat = K.std(0x9a8f7c, { roughness: 0.95 });
      var pillowMat = K.std(0xa8261e, { map: K.texLib.redPaper(), roughness: 0.9, emissive: 0x220605, emissiveIntensity: 0.35 });
      var stoneBaseMat = K.std(0x241a15, { roughness: 0.88 });

      /* ================= 地面 ================= */

      var floor = K.ground(14.2, 12.2, floorMat);
      W.add(floor);
      var carpet = K.ground(2.6, 11.4, carpetMat);
      carpet.position.set(0, 0.015, 0);
      W.add(carpet);

      /* ================= 墙体 ================= */

      // 北墙（正面 2.6 高）
      box(W, 14.3, 2.6, 0.24, wallMat, 0, 0, -6);
      box(W, 14.3, 0.45, 0.3, darkWood, 0, 0, -5.92);
      // 东西墙（2.2 高）
      box(W, 0.24, 2.2, 12.3, wallMat, -7, 0, 0);
      box(W, 0.24, 2.2, 12.3, wallMat, 7, 0, 0);
      box(W, 0.3, 0.42, 12.3, darkWood, -6.93, 0, 0);
      box(W, 0.3, 0.42, 12.3, darkWood, 6.93, 0, 0);
      // 南墙（1.5 高，中间留门洞 = 入场处，保证出生点可见）
      box(W, 5.75, 1.5, 0.24, wallMat, -4.125, 0, 6);
      box(W, 5.75, 1.5, 0.24, wallMat, 4.125, 0, 6);
      box(W, 0.18, 1.75, 0.32, darkWood, -1.2, 0, 6);
      box(W, 0.18, 1.75, 0.32, darkWood, 1.2, 0, 6);
      box(W, 2.9, 0.2, 0.34, darkWood, 0, 1.5, 6);
      // 门楼囍匾（朝镜头一侧）
      plane(W, 1.5, 0.5, K.std(0xffffff, {
        map: K.textTex('r5_door_xi', '囍', { w: 256, h: 128, bg: '#8f1b15', color: '#e8c15a', fontSize: 92, border: '#c9a24a', borderWidth: 6 }),
        roughness: 0.85, emissive: 0x2a0a06, emissiveIntensity: 0.5
      }), 0, 1.78, 6.18, 0);
      // 北墙顶部帷幔
      box(W, 14.0, 0.3, 0.16, redClothMat, 0, 2.3, -5.8);
      box(W, 14.0, 0.05, 0.18, goldMat, 0, 2.3, -5.79);

      /* ================= 北墙：囍 / 帷幔 / 对联 ================= */

      var bigXi = plane(W, 2.1, 2.1, xiMat, 0, 0.38, -5.84, 0);
      bigXi.renderOrder = 2;
      plane(W, 1.9, 2.5, curtainMat, -2.6, 0.02, -5.84, 0);
      plane(W, 1.9, 2.5, curtainMat, 2.6, 0.02, -5.84, 0);
      var cl = K.couplet('囍字成双迎纸客', { h: 1.9, w: 0.42 });
      cl.position.set(-4.05, 1.2, -5.82); W.add(cl);
      var cr = K.couplet('红烛垂泪照空堂', { h: 1.9, w: 0.42 });
      cr.position.set(4.05, 1.2, -5.82); W.add(cr);

      // 东西墙竖幅
      var banMat = K.std(0xffffff, {
        map: K.textTex('r5_banner_wall', '百年好合', { w: 128, h: 384, bg: '#8e1612', color: '#f0d27a', vertical: true, fontSize: 76, pad: 18, border: '#c9a24a', borderWidth: 4 }),
        roughness: 0.88, emissive: 0x1c0806, emissiveIntensity: 0.4
      });
      plane(W, 0.62, 1.86, banMat, -6.86, 0.32, -3.6, PI / 2);
      plane(W, 0.62, 1.86, banMat, 6.86, 0.32, -3.6, -PI / 2);

      /* ================= 四角红柱 ================= */

      function pillar(x, z, h) {
        var p = K.cyl(0.2, 0.24, h, lacquerMat, 12);
        p.position.set(x, 0.12, z); W.add(p);
        var band = K.cyl(0.25, 0.25, 0.12, goldMat, 12);
        band.position.set(x, h - 0.3, z); W.add(band);
        var base = K.cyl(0.3, 0.36, 0.18, stoneBaseMat, 12);
        base.position.set(x, 0, z); W.add(base);
      }
      pillar(-6.1, -5.0, 2.6);
      pillar(6.1, -5.0, 2.6);
      pillar(-6.1, 5.05, 2.2);
      pillar(6.1, 5.05, 2.2);

      /* ================= 灯笼（2 盏带光 + 2 盏纯装饰） ================= */

      var lan1 = K.lantern({ r: 0.3, cord: 0.55, light: true, intensity: 0.9 });
      lan1.position.set(-3.3, 2.0, -2.9); W.add(lan1);
      var lan2 = K.lantern({ r: 0.3, cord: 0.55, light: true, intensity: 0.9 });
      lan2.position.set(3.3, 2.0, -2.9); W.add(lan2);
      var lan3 = K.lantern({ r: 0.26, cord: 0.5, light: false });
      lan3.position.set(-5.0, 1.95, 2.5); W.add(lan3);
      var lan4 = K.lantern({ r: 0.26, cord: 0.5, light: false });
      lan4.position.set(5.0, 1.95, 2.5); W.add(lan4);

      /* ================= 供桌（常驻装饰）+ 高烛 ================= */

      var altar = new T.Group();
      altar.position.set(0, 0, -1.9);
      W.add(altar);
      box(altar, 1.95, 0.78, 0.56, darkWood, 0, 0.02, 0);
      box(altar, 2.3, 0.1, 0.9, lacquerMat, 0, 0.8, 0);          // 桌面 y=0.90
      box(altar, 2.34, 0.52, 0.04, redClothMat, 0, 0.36, 0.46);  // 桌围
      box(altar, 2.36, 0.06, 0.05, goldMat, 0, 0.36, 0.465);
      var clothXi = plane(altar, 0.44, 0.44, xiMat, 0, 0.44, 0.49, 0);
      clothXi.renderOrder = 2;
      // 小香炉 + 线香
      var censer = K.cyl(0.1, 0.13, 0.14, bronzeMat, 12);
      censer.position.set(-0.64, 0.9, -0.16); altar.add(censer);
      for (var ci = 0; ci < 2; ci++) {
        var stick = K.cyl(0.007, 0.007, 0.3, stickMat, 5);
        stick.position.set(-0.64 + (ci === 0 ? -0.03 : 0.03), 1.03, -0.16);
        stick.rotation.z = ci === 0 ? 0.1 : -0.1;
        altar.add(stick);
      }
      // 烛台 + 两支高烛（共用 1 个点光）
      [-0.88, 0.88].forEach(function (x) {
        var stand = K.cyl(0.06, 0.12, 0.12, goldMat, 10);
        stand.position.set(x, 0.9, 0.05); altar.add(stand);
      });
      var c1 = K.candle({ h: 0.42, intensity: 1.5 });
      c1.position.set(-0.88, 1.02, 0.05); altar.add(c1);
      var c2 = K.candle({ h: 0.42, intensity: 1.5 });
      c2.remove(c2.userData.light);   // 复用 c1 的点光，全场点光不超过 4 盏
      c2.position.set(0.88, 1.02, 0.05); altar.add(c2);
      // 卷轴靠架
      box(altar, 0.74, 0.2, 0.14, darkWood, 0, 0.9, -0.3);

      /* ================= 婚书（o_r5_weddingbook，r5_corners_done 后显形） ================= */

      var bookRoot = new T.Group();
      bookRoot.position.set(0, 0.92, -2.02);
      bookRoot.rotation.x = -0.72;
      W.add(bookRoot);
      var bookMat = K.std(0xffffff, { map: hunyueTex, roughness: 0.85, emissive: 0x3a0c07, emissiveIntensity: 0.5 });
      var bookPlane = K.plane(0.95, 0.6, bookMat);
      bookRoot.add(bookPlane);
      var rodB = K.cyl(0.032, 0.032, 1.08, darkWood, 8);
      rodB.rotation.z = PI / 2; rodB.position.set(0.54, -0.02, 0.014); bookRoot.add(rodB);
      var rodT = K.cyl(0.028, 0.028, 1.06, darkWood, 8);
      rodT.rotation.z = PI / 2; rodT.position.set(0.53, 0.6, 0.014); bookRoot.add(rodT);
      var inkBlot = K.plane(0.4, 0.2, K.basic(0xffffff, { map: inkTex, transparent: true, opacity: 1, depthWrite: false }));
      inkBlot.position.set(0.174, 0.062, 0.016);
      inkBlot.visible = false;
      bookPlane.add(inkBlot);
      ctx.reg('o_r5_weddingbook', bookRoot, { anchor: [0, 1.1, -1.9], radius: 2.0 });

      /* ================= 纸新娘 + 太师椅（o_r5_bride） ================= */

      var brideRoot = new T.Group();
      brideRoot.position.set(0, 0, -3.8);
      W.add(brideRoot);

      // 太师椅
      box(brideRoot, 1.15, 0.12, 0.85, lacquerMat, 0, 0.46, -0.05);
      [[-0.5, -0.38], [0.5, -0.38], [-0.5, 0.3], [0.5, 0.3]].forEach(function (lp) {
        box(brideRoot, 0.08, 0.46, 0.08, lacquerMat, lp[0], 0, lp[1]);
      });
      box(brideRoot, 1.15, 1.05, 0.09, lacquerMat, 0, 0.55, -0.45);
      box(brideRoot, 1.38, 0.13, 0.15, lacquerMat, 0, 1.6, -0.45);
      box(brideRoot, 0.1, 0.1, 0.8, lacquerMat, -0.54, 0.74, -0.05);
      box(brideRoot, 0.1, 0.1, 0.8, lacquerMat, 0.54, 0.74, -0.05);
      // 椅后喜屏
      plane(brideRoot, 1.0, 2.1, curtainMat, -1.45, 0.02, -0.55, 0);
      plane(brideRoot, 1.0, 2.1, curtainMat, 1.45, 0.02, -0.55, 0);
      box(brideRoot, 3.94, 0.28, 0.12, redClothMat, 0, 2.02, -0.55);
      box(brideRoot, 3.98, 0.06, 0.14, goldMat, 0, 2.02, -0.53);
      var bShadow = K.blobShadow(2.9, 2.4, 0.32);
      bShadow.position.set(0, 0.012, -0.05); brideRoot.add(bShadow);

      // 纸新娘（可起身）
      var brideDoll = new T.Group();
      brideDoll.position.set(0, 0.02, 0.02);
      brideRoot.add(brideDoll);
      var bEff = K.effigy({ h: 1.75, eyes: false, arms: true });
      for (var bi = bEff.children.length - 1; bi >= 0; bi--) {
        if (bEff.children[bi].renderOrder === 1) bEff.children[bi].visible = false;
      }
      bEff.scale.set(0.92, 0.8, 0.92);
      bEff.position.set(0, 0.56, -0.18);
      brideDoll.add(bEff);
      var bDress = K.cyl(0.21, 0.56, 1.06, dressMat, 16);
      bDress.position.set(0, 0.01, -0.12);
      brideDoll.add(bDress);
      var bSash = K.cyl(0.222, 0.234, 0.07, goldMat, 16);
      bSash.position.set(0, 0.93, -0.12);
      brideDoll.add(bSash);
      var veilGroup = new T.Group();
      veilGroup.position.set(0, 1.3, -0.18);
      brideDoll.add(veilGroup);
      var veil = K.cyl(0.1, 0.36, 0.64, veilMat, 16);
      veilGroup.add(veil);
      var veilBand = K.cyl(0.362, 0.372, 0.05, goldMat, 16);
      veilBand.position.y = 0.0;
      veilGroup.add(veilBand);
      ctx.reg('o_r5_bride', brideRoot, { anchor: [0, 1.5, -3.6], radius: 2.8 });

      /* ================= 四角纸替（o_r5_corners） ================= */

      var cornersRoot = new T.Group();
      cornersRoot.position.set(0, 0, 0.5);
      W.add(cornersRoot);
      var cornerDefs = [{ x: -3.0, z: -0.8 }, { x: 3.0, z: -0.8 }, { x: -3.0, z: 1.8 }, { x: 3.0, z: 1.8 }];
      var cornerItems = [];
      cornerDefs.forEach(function (d, idx) {
        var lx = d.x, lz = d.z - 0.5;
        var g = new T.Group();
        g.position.set(lx, 0, lz);
        cornersRoot.add(g);
        var face = Math.atan2(-lx, -lz);
        var eff = K.effigy({ h: 1.5, eyes: true });
        // 眼珠用独立材质，烧化时一并隐藏（整具纸替隐藏）
        eff.rotation.y = face;
        g.add(eff);
        // 脚前小香炉
        var bx = Math.sin(face) * 0.5, bz = Math.cos(face) * 0.5;
        var bowl = K.cyl(0.13, 0.09, 0.1, bronzeMat, 12);
        bowl.position.set(bx, 0, bz);
        g.add(bowl);
        for (var i = 0; i < 2; i++) {
          var st = K.cyl(0.007, 0.007, 0.34, stickMat, 5);
          st.position.set(bx + (i === 0 ? -0.03 : 0.03), 0.1, bz);
          st.rotation.z = i === 0 ? 0.1 : -0.1;
          g.add(st);
        }
        // 烧化后的余烬 + 灰堆
        var ember = K.sphere(0.2, K.basic(0xff6a1e, { transparent: true, opacity: 0.55, depthWrite: false }), 10);
        ember.scale.set(1, 0.32, 1);
        ember.position.set(0, 0.1, 0);
        ember.visible = false;
        g.add(ember);
        var ember2 = K.sphere(0.1, K.basic(0xffd070, { transparent: true, opacity: 0.7, depthWrite: false }), 8);
        ember2.scale.set(1, 0.4, 1);
        ember2.position.set(0.07, 0.16, 0.05);
        ember2.visible = false;
        g.add(ember2);
        var ash = K.cyl(0.26, 0.36, 0.1, ashMat, 12);
        ash.position.set(0, 0, 0.02);
        ash.visible = false;
        g.add(ash);
        cornerItems.push({ g: g, eff: eff, ember: ember, ember2: ember2, ash: ash, phase: idx * 1.3 });
      });
      ctx.reg('o_r5_corners', cornersRoot, { anchor: [0, 1.2, 0.5], radius: 3.2 });

      /* ================= 火盆（o_r5_brazier） ================= */

      var brazierRoot = new T.Group();
      brazierRoot.position.set(0, 0, 2.0);
      W.add(brazierRoot);
      var ped = K.cyl(0.16, 0.3, 0.22, bronzeDark, 12); brazierRoot.add(ped);
      var pedTop = K.cyl(0.26, 0.2, 0.06, bronzeMat, 12); pedTop.position.y = 0.22; brazierRoot.add(pedTop);
      var basin = K.cyl(0.5, 0.26, 0.34, bronzeMat, 20); basin.position.y = 0.24; brazierRoot.add(basin);   // 0.24..0.58
      var rim = K.cyl(0.54, 0.54, 0.06, bronzeDark, 20); rim.position.y = 0.54; brazierRoot.add(rim);       // 0.54..0.60
      var bed = K.cyl(0.46, 0.46, 0.05, ashMat, 18); bed.position.y = 0.55; brazierRoot.add(bed);            // 顶 0.60
      for (var pi = 0; pi < 5; pi++) {
        var pm = K.ground(0.2, 0.14, jossMat);
        pm.position.set(Math.cos(pi * 1.7) * 0.22, 0.615 + pi * 0.004, Math.sin(pi * 1.7) * 0.16);
        pm.rotation.y = pi * 1.1;
        brazierRoot.add(pm);
      }
      var brazEmbers = [];
      for (var ei = 0; ei < 3; ei++) {
        var em = K.sphere(0.1 + ei * 0.03, K.basic(ei === 1 ? 0xffc060 : 0xff5a1e, { transparent: true, opacity: 0.75, depthWrite: false }), 8);
        em.scale.set(1, 0.5, 1);
        em.position.set((ei - 1) * 0.16, 0.62, ei % 2 ? 0.1 : -0.08);
        em.visible = false;
        brazierRoot.add(em);
        brazEmbers.push(em);
      }
      var flameDefs = [
        [0, 0.58, 0, 0.2, 0.85, 0xff7a1e, 0.85],
        [-0.16, 0.6, 0.06, 0.15, 0.62, 0xff9a2a, 0.8],
        [0.16, 0.6, -0.05, 0.14, 0.58, 0xff6a1a, 0.8],
        [0.05, 0.6, 0.14, 0.12, 0.5, 0xffb040, 0.85],
        [-0.06, 0.6, -0.14, 0.12, 0.46, 0xffd060, 0.9],
        [0.0, 0.62, 0.02, 0.1, 0.42, 0xfff0a0, 0.95]
      ];
      var brazFlames = [], flameBase = [];
      flameDefs.forEach(function (f) {
        var fm = K.cyl(0.015, f[3], f[4], K.basic(f[5], { transparent: true, opacity: f[6], depthWrite: false }), 8);
        fm.position.set(f[0], f[1], f[2]);
        fm.visible = false;
        brazierRoot.add(fm);
        brazFlames.push(fm);
        flameBase.push({ x: f[0], y: f[1], z: f[2] });
      });
      var brazierLight = new T.PointLight(0xff7a2a, 0, 7.5, 1.8);
      brazierLight.position.set(0, 1.0, 0);
      brazierRoot.add(brazierLight);
      ctx.reg('o_r5_brazier', brazierRoot, { offset: [0, 0.9, 0], radius: 2.1 });

      /* ================= 卢承宗·病榻（o_r5_luchengzong） ================= */

      var sickRoot = new T.Group();
      sickRoot.position.set(-4.8, 0, -1.6);
      W.add(sickRoot);
      box(sickRoot, 2.0, 0.42, 1.3, darkWood, 0, 0.04, 0);              // 榻身 0.04..0.46
      box(sickRoot, 1.92, 0.16, 1.22, mattressMat, 0, 0.46, 0);         // 褥子 0.46..0.62
      [[-0.96, -0.6], [0.96, -0.6], [-0.96, 0.6], [0.96, 0.6]].forEach(function (pp) {
        box(sickRoot, 0.08, 1.4, 0.08, lacquerMat, pp[0], 0.46, pp[1]);  // 架子床柱
      });
      box(sickRoot, 2.08, 0.08, 1.42, lacquerMat, 0, 1.86, 0);           // 床顶
      box(sickRoot, 2.1, 0.18, 0.03, redClothMat, 0, 1.7, 0.7);          // 床檐
      plane(sickRoot, 1.9, 1.3, curtainMat, 0, 0.5, -0.64, 0);           // 后帐
      plane(sickRoot, 1.25, 1.3, curtainMat, -1.0, 0.5, 0, PI / 2);      // 西侧帐
      box(sickRoot, 0.46, 0.1, 0.52, pillowMat, -0.42, 0.6, 0);          // 枕
      box(sickRoot, 1.05, 0.24, 1.06, redClothMat, 0.33, 0.62, 0);       // 喜被
      var sShadow = K.blobShadow(2.7, 1.9, 0.32);
      sShadow.position.set(0, 0.012, 0);
      sickRoot.add(sShadow);

      // 躺着的卢承宗：纸人骨架 + 喜服 + 青灰纸脸
      var groom = new T.Group();
      groom.position.set(0.65, 0.74, 0);
      groom.rotation.z = PI / 2;    // 头朝西、面朝上
      groom.scale.setScalar(0.82);
      sickRoot.add(groom);
      var gEff = K.effigy({ h: 1.75, eyes: false, faceTex: sickFaceTex });
      for (var gi = gEff.children.length - 1; gi >= 0; gi--) {
        if (gEff.children[gi].renderOrder === 1) gEff.children[gi].visible = false;
      }
      groom.add(gEff);
      var gRobe = K.cyl(0.11, 0.31, 1.02, dressMat, 12);
      gRobe.position.y = 0.02;
      groom.add(gRobe);
      var gSash = K.cyl(0.236, 0.246, 0.09, goldMat, 12);
      gSash.position.y = 0.62;
      groom.add(gSash);
      ctx.reg('o_r5_luchengzong', sickRoot, { offset: [0.5, 1.0, 0], radius: 2.2 });

      /* ================= 状态钩子 / 每帧动画 ================= */

      var emberActive = false, emberT = 0;
      var brideTarget = 0, brideRise = 0;
      var brazErased = false, brazBurned = false;
      var i;

      ctx.hook(function (state) {
        if (!state) return;
        var f = state.flags || {};
        var done = !!f.r5_corners_done;
        var erased = !!f.r5_name_erased;
        var burned = !!f.r5_burned || state.phase === 'ended';

        // 供桌红烛常明
        c1.userData.setLit(true);
        c2.userData.setLit(true);

        // 四角纸替：归位后烧化 → 只剩灰堆与余烬
        for (i = 0; i < cornerItems.length; i++) {
          var ci = cornerItems[i];
          ci.eff.visible = !done;
          ci.ash.visible = done;
          ci.ember.visible = done;
          ci.ember2.visible = done;
        }
        if (done && !emberActive) { emberActive = true; emberT = 0; }
        if (!done) { emberActive = false; emberT = 0; }

        // 婚书：涂名
        inkBlot.visible = erased;

        // 纸新娘：起身
        brideTarget = done ? 1 : 0;

        // 火盆
        brazErased = erased;
        brazBurned = burned;
        for (i = 0; i < brazEmbers.length; i++) brazEmbers[i].visible = erased || burned;
        for (i = 0; i < brazFlames.length; i++) brazFlames[i].visible = burned;
      });

      ctx.anim(function (dt, t, state) {
        // 红烛摇曳
        var f1 = c1.userData.flame, f2 = c2.userData.flame;
        var s1 = 1 + Math.sin(t * 16) * 0.15 + Math.sin(t * 6.7) * 0.08;
        f1.scale.set(0.72 * (1 + Math.sin(t * 12) * 0.1), 1.55 * s1, 0.72);
        f2.scale.set(0.72 * (1 + Math.cos(t * 10) * 0.1), 1.55 * (1 + Math.cos(t * 14) * 0.15), 0.72);
        c1.userData.light.intensity = 1.5 + Math.sin(t * 9) * 0.2;

        // 纸新娘缓缓起身、微微前倾、盖头轻颤
        if (brideRise !== brideTarget) {
          brideRise += (brideTarget - brideRise) * Math.min(1, dt * 1.1);
          if (Math.abs(brideTarget - brideRise) < 0.002) brideRise = brideTarget;
        }
        var r = brideRise;
        brideDoll.position.y = 0.02 + 0.12 * r + Math.sin(t * 1.6) * 0.012 * r;
        brideDoll.rotation.x = 0.07 * r;
        veilGroup.rotation.x = 0.1 * r + Math.sin(t * 1.9) * 0.025 * r;
        veilGroup.rotation.z = Math.sin(t * 0.9) * 0.03 * r;

        // 火盆：涂名后余烬微光，焚书后烈焰
        var k;
        if (brazBurned) {
          brazierLight.intensity = 2.6 + Math.sin(t * 13) * 0.45 + Math.sin(t * 7.3) * 0.3;
          for (k = 0; k < brazFlames.length; k++) {
            var fm = brazFlames[k], ph = k * 1.7;
            var fy = 1 + Math.sin(t * (8 + k * 1.3) + ph) * 0.28 + Math.sin(t * 17 + ph) * 0.1;
            var fx = 1 + Math.cos(t * 6 + ph) * 0.14;
            fm.scale.set(fx, fy, fx);
            fm.position.x = flameBase[k].x + Math.sin(t * 5 + ph) * 0.03;
            fm.position.z = flameBase[k].z + Math.cos(t * 4.3 + ph) * 0.02;
            fm.rotation.z = Math.sin(t * 4 + ph) * 0.12;
          }
          for (k = 0; k < brazEmbers.length; k++) {
            brazEmbers[k].material.opacity = 0.65 + Math.sin(t * 6 + k * 1.9) * 0.2;
          }
        } else if (brazErased) {
          brazierLight.intensity = 0.55 + Math.sin(t * 2.4) * 0.15;
          for (k = 0; k < brazEmbers.length; k++) {
            var es = 0.85 + Math.sin(t * 2.2 + k * 2.1) * 0.18;
            brazEmbers[k].scale.set(es, 0.5 * es, es);
            brazEmbers[k].material.opacity = 0.5 + Math.sin(t * 2.6 + k * 1.7) * 0.22;
          }
        } else {
          brazierLight.intensity = 0;
        }

        // 四角纸替余烬：烧化瞬间一旺，随后收敛成暗红余火
        if (emberActive) {
          emberT += dt;
          var decay = Math.exp(-emberT * 0.4);
          for (k = 0; k < cornerItems.length; k++) {
            var cq = cornerItems[k];
            var pw = 0.32 + 0.68 * decay;
            var fl = 1 + Math.sin(t * 14 + cq.phase) * 0.12 + Math.sin(t * 6.1 + cq.phase) * 0.1;
            cq.ember.material.opacity = Math.min(0.9, 0.3 + 0.55 * pw * fl);
            cq.ember2.scale.set(1 + 0.12 * Math.sin(t * 9 + cq.phase), 0.4, 1 + 0.12 * Math.sin(t * 9 + cq.phase));
            cq.ember2.material.opacity = Math.min(0.95, 0.35 + 0.55 * pw * fl);
          }
        }
      });
    }
  };
})(window);
