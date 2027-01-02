/**
 * scenes-t7.js — T5 戏台终幕（t7）程序化场景与结局演出（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t7
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;
  var FONT = '"KaiTi","STKaiti",serif';

  SCENES.t7 = {
    bounds: { minX: -6.6, maxX: 6.6, minZ: -5.6, maxZ: 5.8 },
    spawn: { x: 0, z: 4.05, face: Math.PI },
    lighting: {
      hemiSky: 0x7f7268, hemiGround: 0x2a1c18, hemiIntensity: 0.9,
      ambColor: 0x9a8874, ambIntensity: 0.32,
      dirColor: 0x8fa2b6, dirIntensity: 0.4,
      bg: 0x080606, ringColor: GOLD_LIT
    },
    colliders: [
      { x: 0, z: -3.9, w: 9.8, d: 3.0 },     // 戏台台基
      { x: 0, z: 1.25, w: 7.9, d: 3.5 },     // 台下看客席
      { x: -6.15, z: -1.2, w: 0.75, d: 1.1 },// 西墙戏箱
      { x: 5.85, z: -1.45, r: 0.32 }         // 水牌
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 3.05;
      var STAGE_Y = 0.18;
      var CURT_W = 4.4, CURT_H = 2.58, CURT_Z = -4.76;

      function smooth(x) {
        x = Math.max(0, Math.min(1, x));
        return x * x * (3 - 2 * x);
      }

      /* ---------- 贴图 ---------- */
      function radialTex(key, inner, mid, outer) {
        return K.tex(key, 128, 128, function (c, w, h) {
          var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
          g.addColorStop(0, inner);
          g.addColorStop(0.45, mid);
          g.addColorStop(1, outer);
          c.fillStyle = g; c.fillRect(0, 0, w, h);
        });
      }
      var glowTex = radialTex('nt_t7_glow', 'rgba(255,214,150,0.95)', 'rgba(255,170,86,0.42)', 'rgba(255,140,60,0)');
      var goldGlowTex = radialTex('nt_t7_goldglow', 'rgba(255,246,210,0.98)', 'rgba(255,214,120,0.5)', 'rgba(255,190,80,0)');
      var coldGlowTex = radialTex('nt_t7_coldglow', 'rgba(220,236,255,0.85)', 'rgba(160,196,226,0.35)', 'rgba(120,160,200,0)');
      var redGlowTex = radialTex('nt_t7_redglow', 'rgba(255,170,120,0.95)', 'rgba(230,70,40,0.5)', 'rgba(180,30,20,0)');

      var ringTex = K.tex('nt_t7_ring', 128, 128, function (c, w, h) {
        c.strokeStyle = 'rgba(255,210,120,0.4)';
        c.lineWidth = 16;
        c.beginPath(); c.arc(w / 2, h / 2, w * 0.38, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = 'rgba(255,240,190,0.95)';
        c.lineWidth = 7;
        c.beginPath(); c.arc(w / 2, h / 2, w * 0.38, 0, Math.PI * 2); c.stroke();
      });

      var paperFaceTex = K.tex('nt_t7_paperface', 96, 96, function (c, w, h) {
        c.fillStyle = '#f3ead6'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 14; i++) {
          c.strokeStyle = 'rgba(150,130,100,' + (0.06 + Math.random() * 0.09) + ')';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(Math.random() * w, Math.random() * h);
          c.lineTo(Math.random() * w, Math.random() * h);
          c.stroke();
        }
        var g = c.createRadialGradient(w * 0.5, h * 0.42, 4, w * 0.5, h * 0.5, w * 0.55);
        g.addColorStop(0, 'rgba(255,251,240,0.92)');
        g.addColorStop(0.7, 'rgba(238,226,204,0.45)');
        g.addColorStop(1, 'rgba(198,182,154,0.55)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });

      var ticketTex = K.tex('nt_t7_ticket', 160, 84, function (c, w, h) {
        c.fillStyle = '#d9b45c'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#a8201a'; c.fillRect(0, 0, w, 11); c.fillRect(0, h - 11, w, 11);
        c.strokeStyle = '#7a1a14'; c.lineWidth = 3; c.strokeRect(7, 7, w - 14, h - 14);
        c.fillStyle = '#4a1410'; c.font = '700 27px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('天字四号', w / 2, h * 0.42);
        c.font = '700 13px ' + FONT; c.fillStyle = '#6a241c';
        c.fillText('目连救母 · 人和台', w / 2, h * 0.74);
        c.fillStyle = 'rgba(90,40,20,0.45)';
        for (var i = 0; i < 7; i++) c.fillRect(w - 22, 14 + i * 8, 4, 4);
      });

      var bflyTex = K.tex('nt_t7_bfly', 64, 64, function (c, w, h) {
        c.fillStyle = '#f0cf7a';
        c.beginPath(); c.ellipse(22, 27, 15, 11, -0.5, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(42, 27, 15, 11, 0.5, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(24, 41, 10, 8, -0.4, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(40, 41, 10, 8, 0.4, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#a8201a'; c.fillRect(30, 17, 4, 32);
      });

      var maskTex = K.tex('nt_t7_maskface', 256, 288, function (c, w, h) {
        c.fillStyle = '#1c1210'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#efe2c6';
        c.beginPath(); c.ellipse(w / 2, h * 0.5, w * 0.37, h * 0.44, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#b8221a';
        c.beginPath(); c.ellipse(w / 2, h * 0.28, w * 0.16, h * 0.12, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.27, h * 0.55, w * 0.12, h * 0.16, -0.5, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.73, h * 0.55, w * 0.12, h * 0.16, 0.5, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#141010'; c.lineWidth = 14; c.lineCap = 'round';
        c.beginPath(); c.moveTo(w * 0.22, h * 0.44); c.quadraticCurveTo(w * 0.36, h * 0.32, w * 0.46, h * 0.42); c.stroke();
        c.beginPath(); c.moveTo(w * 0.78, h * 0.44); c.quadraticCurveTo(w * 0.64, h * 0.32, w * 0.54, h * 0.42); c.stroke();
        c.fillStyle = '#141010';
        c.beginPath(); c.ellipse(w * 0.35, h * 0.49, w * 0.105, h * 0.055, 0.25, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.65, h * 0.49, w * 0.105, h * 0.055, -0.25, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#f4ead2';
        c.beginPath(); c.ellipse(w * 0.35, h * 0.49, w * 0.045, h * 0.022, 0.25, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.65, h * 0.49, w * 0.045, h * 0.022, -0.25, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#241414'; c.lineWidth = 5;
        c.beginPath(); c.moveTo(w * 0.5, h * 0.47); c.lineTo(w * 0.47, h * 0.64); c.lineTo(w * 0.53, h * 0.65); c.stroke();
        c.fillStyle = '#a81c16';
        c.beginPath(); c.ellipse(w / 2, h * 0.73, w * 0.1, h * 0.035, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#6a100c'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(w * 0.39, h * 0.69); c.quadraticCurveTo(w * 0.5, h * 0.75, w * 0.61, h * 0.69); c.stroke();
        c.strokeStyle = '#d9b45c'; c.lineWidth = 5;
        c.beginPath(); c.arc(w * 0.25, h * 0.68, w * 0.07, 0.2, 2.4); c.stroke();
        c.beginPath(); c.arc(w * 0.75, h * 0.68, w * 0.07, Math.PI - 2.4, Math.PI - 0.2); c.stroke();
      });

      var talismanTex = K.tex('nt_t7_talisman', 128, 160, function (c, w, h) {
        c.fillStyle = '#e2c15a'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#a8201a'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
        c.fillStyle = '#a8201a'; c.font = '700 29px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
        var chars = ['敕', '令', '镇', '魂'];
        for (var i = 0; i < chars.length; i++) c.fillText(chars[i], w / 2, 26 + i * 34);
        c.strokeStyle = 'rgba(168,32,26,0.8)'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(16, 18); c.quadraticCurveTo(w / 2, 2, w - 16, 20); c.stroke();
        c.beginPath(); c.moveTo(18, h - 12); c.quadraticCurveTo(w / 2, h - 26, w - 18, h - 10); c.stroke();
      });

      var paintTex = K.tex('nt_t7_paint', 128, 160, function (c, w, h) {
        c.fillStyle = '#b91f18'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 14; i++) {
          c.strokeStyle = i % 2 ? 'rgba(88,10,8,0.5)' : 'rgba(232,62,42,0.5)';
          c.lineWidth = 6 + Math.random() * 8;
          c.beginPath();
          c.moveTo(8 + Math.random() * 20, 10 + i * 10);
          c.quadraticCurveTo(w / 2, 4 + i * 10 + Math.random() * 12, w - 10 - Math.random() * 18, 12 + i * 10);
          c.stroke();
        }
        c.strokeStyle = 'rgba(110,26,18,0.55)'; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8);
        for (var j = 0; j < 30; j++) {
          c.fillStyle = 'rgba(255,200,120,' + (0.08 + Math.random() * 0.12) + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      });

      var shenFaceTex = K.tex('nt_t7_shenface', 160, 176, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h * 0.45, 8, w / 2, h * 0.5, w * 0.62);
        g.addColorStop(0, 'rgba(255,250,242,1)');
        g.addColorStop(0.75, 'rgba(240,224,208,1)');
        g.addColorStop(1, 'rgba(202,164,144,1)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(200,50,60,0.55)';
        c.beginPath(); c.ellipse(w * 0.32, h * 0.42, w * 0.16, h * 0.075, 0.32, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.68, h * 0.42, w * 0.16, h * 0.075, -0.32, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#1a1210'; c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(w * 0.18, h * 0.34); c.quadraticCurveTo(w * 0.32, h * 0.27, w * 0.44, h * 0.35); c.stroke();
        c.beginPath(); c.moveTo(w * 0.82, h * 0.34); c.quadraticCurveTo(w * 0.68, h * 0.27, w * 0.56, h * 0.35); c.stroke();
        c.strokeStyle = '#171010'; c.lineWidth = 5;
        c.beginPath(); c.moveTo(w * 0.2, h * 0.44); c.quadraticCurveTo(w * 0.32, h * 0.4, w * 0.43, h * 0.44); c.stroke();
        c.beginPath(); c.moveTo(w * 0.8, h * 0.44); c.quadraticCurveTo(w * 0.68, h * 0.4, w * 0.57, h * 0.44); c.stroke();
        c.fillStyle = '#141010';
        c.beginPath(); c.ellipse(w * 0.32, h * 0.45, w * 0.035, h * 0.022, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.68, h * 0.45, w * 0.035, h * 0.022, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(150,110,100,0.6)'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(w * 0.5, h * 0.48); c.lineTo(w * 0.48, h * 0.64); c.lineTo(w * 0.53, h * 0.65); c.stroke();
        c.fillStyle = '#e8b0a4';
        c.beginPath(); c.ellipse(w * 0.28, h * 0.62, w * 0.075, h * 0.04, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w * 0.72, h * 0.62, w * 0.075, h * 0.04, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#b41f24';
        c.beginPath(); c.ellipse(w / 2, h * 0.73, w * 0.085, h * 0.032, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(w / 2, h * 0.22, w * 0.03, h * 0.04, 0, 0, Math.PI * 2); c.fill();
      });

      /* ---------- 材质 ---------- */
      var floorMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.94 });
      var stageFloorMat = K.std(0xd2bca4, { map: K.texLib.floorStagePlank(), roughness: 0.88 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var latticeMat = K.std(0xffffff, { map: K.texLib.wallLattice(), roughness: 0.9 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var lacquer = K.std(0x8c1c16, { roughness: 0.62, metalness: 0.05, emissive: 0x1f0504, emissiveIntensity: 0.25 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var brassBright = K.std(GOLD_LIT, { metalness: 0.55, roughness: 0.42, emissive: 0x3a2a0c, emissiveIntensity: 0.45 });
      var curtainTex = K.texLib.curtainVelvet();

      /* ---------- 地面 / 走道 ---------- */
      W.add(K.ground(13.6, 11.8, floorMat));
      var runnerMat = K.std(0xe8d8d0, { map: K.texLib.floorRedCarpet(), roughness: 0.95 });
      var frontRunner = K.ground(10.2, 1.12, runnerMat);
      frontRunner.position.set(0, 0.014, -1.38);
      W.add(frontRunner);
      var aisleL = K.ground(1.3, 5.85, runnerMat);
      aisleL.position.set(-5.05, 0.012, 2.125);
      W.add(aisleL);
      var aisleR = K.ground(1.3, 5.85, runnerMat);
      aisleR.position.set(5.05, 0.012, 2.125);
      W.add(aisleR);

      /* ---------- 墙体 ---------- */
      var northWall = K.box(13.4, WALL_H, 0.24, plasterMat);
      northWall.position.set(0, 0, -5.6); W.add(northWall);
      var westWall = K.box(0.24, WALL_H, 11.6, latticeMat);
      westWall.position.set(-6.6, 0, 0.1); W.add(westWall);
      var eastWall = K.box(0.24, WALL_H, 11.6, plasterMat);
      eastWall.position.set(6.6, 0, 0.1); W.add(eastWall);

      var southL = K.box(5.35, 1.25, 0.24, plasterMat); southL.position.set(-3.925, 0, 5.8); W.add(southL);
      var southR = K.box(5.35, 1.25, 0.24, plasterMat); southR.position.set(3.925, 0, 5.8); W.add(southR);
      var southCapL = K.box(5.35, 0.07, 0.3, darkWood); southCapL.position.set(-3.925, 1.25, 5.8); W.add(southCapL);
      var southCapR = K.box(5.35, 0.07, 0.3, darkWood); southCapR.position.set(3.925, 1.25, 5.8); W.add(southCapR);
      var jambL = K.box(0.18, 2.05, 0.34, darkWood); jambL.position.set(-1.34, 0, 5.68); W.add(jambL);
      var jambR = K.box(0.18, 2.05, 0.34, darkWood); jambR.position.set(1.34, 0, 5.68); W.add(jambR);
      var lintel = K.box(2.86, 0.2, 0.34, darkWood); lintel.position.set(0, 2.05, 5.68); W.add(lintel);
      var threshold = K.box(2.5, 0.05, 0.34, darkWood); threshold.position.set(0, 0, 5.68); W.add(threshold);
      var doorVoid = K.plane(2.5, 2.05, K.basic(0x050404)); doorVoid.position.set(0, 0.02, 5.90); W.add(doorVoid);
      var dawnGlowMat = K.basic(0xffe6b8, { map: goldGlowTex, transparent: true, opacity: 0, depthWrite: false });
      var dawnGlow = new T.Mesh(new T.PlaneGeometry(2.36, 1.95), dawnGlowMat);
      dawnGlow.position.set(0, 1.0, 5.96);
      W.add(dawnGlow);

      var doorHingeL = new T.Group(); doorHingeL.position.set(-1.25, 0.02, 5.72); W.add(doorHingeL);
      var doorPanelL = K.box(1.2, 1.95, 0.07, redWood); doorHingeL.add(doorPanelL);
      var doorInsetL = K.box(0.9, 0.72, 0.03, K.std(0x3a2418, { roughness: 0.82 }));
      doorInsetL.position.set(0.6, 1.02, 0.045); doorHingeL.add(doorInsetL);
      var doorInsetL2 = K.box(0.9, 0.62, 0.03, K.std(0x3a2418, { roughness: 0.82 }));
      doorInsetL2.position.set(0.6, 0.22, 0.045); doorHingeL.add(doorInsetL2);
      var doorRingL = new T.Mesh(new T.TorusGeometry(0.09, 0.022, 6, 14), brass);
      doorRingL.position.set(0.96, 0.98, 0.09); doorHingeL.add(doorRingL);

      var doorHingeR = new T.Group(); doorHingeR.position.set(1.25, 0.02, 5.72); W.add(doorHingeR);
      var doorPanelR = K.box(1.2, 1.95, 0.07, redWood); doorPanelR.position.x = -0.6; doorHingeR.add(doorPanelR);
      var doorInsetR = K.box(0.9, 0.72, 0.03, K.std(0x3a2418, { roughness: 0.82 }));
      doorInsetR.position.set(-0.6, 1.02, 0.045); doorHingeR.add(doorInsetR);
      var doorInsetR2 = K.box(0.9, 0.62, 0.03, K.std(0x3a2418, { roughness: 0.82 }));
      doorInsetR2.position.set(-0.6, 0.22, 0.045); doorHingeR.add(doorInsetR2);
      var doorRingR = new T.Mesh(new T.TorusGeometry(0.09, 0.022, 6, 14), brass);
      doorRingR.position.set(-0.96, 0.98, 0.09); doorHingeR.add(doorRingR);

      // 墙裙
      var skirtW = K.box(0.1, 0.5, 11.4, darkWood); skirtW.position.set(-6.48, 0, 0.1); W.add(skirtW);
      var skirtE = K.box(0.1, 0.5, 11.4, darkWood); skirtE.position.set(6.48, 0, 0.1); W.add(skirtE);
      var skirtSL = K.box(5.3, 0.45, 0.1, darkWood); skirtSL.position.set(-3.925, 0, 5.67); W.add(skirtSL);
      var skirtSR = K.box(5.3, 0.45, 0.1, darkWood); skirtSR.position.set(3.925, 0, 5.67); W.add(skirtSR);

      // 东西墙楹联
      var cpFrameR = K.box(0.06, 1.86, 0.42, darkWood); cpFrameR.position.set(6.49, 1.0, -3.9); W.add(cpFrameR);
      var cpR = K.couplet('一曲霓裳传玉笛', { w: 0.34, h: 1.75 });
      cpR.rotation.y = -Math.PI / 2; cpR.position.set(6.45, 1.05, -3.9); W.add(cpR);
      var cpFrameL = K.box(0.06, 1.86, 0.42, darkWood); cpFrameL.position.set(-6.49, 1.0, -3.9); W.add(cpFrameL);
      var cpL = K.couplet('四围云锦护梨园', { w: 0.34, h: 1.75 });
      cpL.rotation.y = Math.PI / 2; cpL.position.set(-6.45, 1.05, -3.9); W.add(cpL);

      /* ---------- 戏台台基 ---------- */
      var stageBase = K.box(9.8, STAGE_Y, 3.0, K.std(0xb09880, { map: K.texLib.wood(), roughness: 0.86 }));
      stageBase.position.set(0, 0, -3.9); W.add(stageBase);
      var stageTop = K.ground(9.8, 3.0, stageFloorMat);
      stageTop.position.set(0, STAGE_Y + 0.004, -3.9); W.add(stageTop);
      var frontPanel = K.box(9.7, 0.13, 0.05, lacquer); frontPanel.position.set(0, 0.01, -2.375); W.add(frontPanel);
      var frontTrim = K.box(9.74, 0.035, 0.055, brass); frontTrim.position.set(0, 0.14, -2.375); W.add(frontTrim);
      var stageStep = K.box(1.7, 0.09, 0.24, darkWood); stageStep.position.set(0, 0, -2.28); W.add(stageStep);
      var stageStepTrim = K.box(1.74, 0.025, 0.26, brass); stageStepTrim.position.set(0, 0.09, -2.28); W.add(stageStepTrim);
      var stagePlaque = K.plane(0.84, 0.115, K.std(0xffffff, {
        map: K.textTex('nt_t7_stageplaque', '人和台', {
          w: 192, h: 48, bg: '#3a0f0c', color: '#f0cf7a', fontSize: 30, pad: 6,
          border: '#c9a24a', borderWidth: 3, font: FONT
        }),
        roughness: 0.8, emissive: 0x2a1c0a, emissiveIntensity: 0.45
      }));
      stagePlaque.position.set(0, 0.018, -2.335); W.add(stagePlaque);

      // 戏台后壁
      var backPanel = K.box(9.6, 2.85, 0.07, K.std(0x3a100d, { roughness: 0.85, emissive: 0x140404, emissiveIntensity: 0.35 }));
      backPanel.position.set(0, STAGE_Y, -5.44); W.add(backPanel);
      var backPanelTrim = K.box(9.64, 0.06, 0.1, brass);
      backPanelTrim.position.set(0, STAGE_Y + 2.8, -5.44); W.add(backPanelTrim);

      /* ---------- 守旧大幕（两片，可中分拉开） ---------- */
      var curtainRoot = new T.Group(); W.add(curtainRoot);
      var curtL = K.curtainRig({ w: CURT_W, h: CURT_H, layers: 2, segX: 14, segY: 7 });
      curtL.position.set(-CURT_W / 2, STAGE_Y, CURT_Z);
      curtainRoot.add(curtL);
      var curtR = K.curtainRig({ w: CURT_W, h: CURT_H, layers: 2, segX: 14, segY: 7 });
      curtR.position.set(CURT_W / 2, STAGE_Y, CURT_Z);
      curtainRoot.add(curtR);
      var valanceMat = K.std(0xffffff, { map: curtainTex, roughness: 0.94, emissive: 0x1e0605, emissiveIntensity: 0.4, side: T.DoubleSide });
      var valance = K.plane(9.3, 0.44, valanceMat);
      valance.position.set(0, 2.6, -4.66); curtainRoot.add(valance);
      var valanceFringe = K.box(9.32, 0.05, 0.06, brass);
      valanceFringe.position.set(0, 2.58, -4.64); curtainRoot.add(valanceFringe);
      var curtainRod = K.cyl(0.04, 0.04, 9.3, brass, 8);
      curtainRod.rotation.z = -Math.PI / 2;
      curtainRod.position.set(-4.65, 2.56, -4.78);
      curtainRoot.add(curtainRod);
      ctx.reg('o_t7_curtain', curtainRoot, { anchor: [0, 1.35, -3.95], radius: 2.4 });

      /* ---------- 幕后沈浮生（剪影 → 显形） ---------- */
      var shenGlowMat = K.basic(0xcfe0f2, { map: coldGlowTex, transparent: true, opacity: 0, depthWrite: false });
      var shenGlow = new T.Mesh(new T.PlaneGeometry(3.0, 2.6), shenGlowMat);
      shenGlow.position.set(0, 1.4, -5.33);
      W.add(shenGlow);

      var shen = new T.Group();
      shen.position.set(0, STAGE_Y, -5.06);
      W.add(shen);
      var robeMat = K.std(0xb0221a, { map: K.texLib.redPaper(), roughness: 0.68, emissive: 0x3a0806, emissiveIntensity: 0.42 });
      var robeGold = K.std(GOLD, { metalness: 0.5, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.4 });
      var silkMat = K.std(0xf2ece0, { roughness: 0.78, side: T.DoubleSide, emissive: 0x3a3830, emissiveIntensity: 0.35 });
      var shenSkin = K.std(0xf0e2d0, { roughness: 0.85, emissive: 0x3a2c24, emissiveIntensity: 0.35 });
      var shenHair = K.std(0x181210, { roughness: 0.94 });

      var robeSkirt = K.cyl(0.25, 0.47, 1.02, robeMat, 14); robeSkirt.position.y = 0.04; shen.add(robeSkirt);
      var skirtHem = K.cyl(0.48, 0.49, 0.08, robeGold, 14); skirtHem.position.y = 0.0; shen.add(skirtHem);
      var torso = K.cyl(0.2, 0.26, 0.42, robeMat, 12); torso.position.y = 1.03; shen.add(torso);
      var waistSash = K.cyl(0.27, 0.29, 0.1, robeGold, 14); waistSash.position.y = 1.0; shen.add(waistSash);
      var cloudCollar = K.cyl(0.2, 0.4, 0.12, robeGold, 14); cloudCollar.position.y = 1.34; shen.add(cloudCollar);
      var chestStrip = K.box(0.14, 0.6, 0.03, robeGold); chestStrip.position.set(0, 0.45, 0.35); shen.add(chestStrip);
      var collarL = K.box(0.07, 0.28, 0.03, silkMat); collarL.position.set(-0.09, 1.24, 0.19); collarL.rotation.z = 0.42; shen.add(collarL);
      var collarR = K.box(0.07, 0.28, 0.03, silkMat); collarR.position.set(0.09, 1.24, 0.19); collarR.rotation.z = -0.42; shen.add(collarR);
      var armL = K.cyl(0.055, 0.07, 0.4, robeMat, 8); armL.position.set(-0.33, 1.06, 0.03); armL.rotation.z = -0.32; shen.add(armL);
      var armR = K.cyl(0.055, 0.07, 0.4, robeMat, 8); armR.position.set(0.33, 1.06, 0.03); armR.rotation.z = 0.32; shen.add(armR);
      var sleeveL = K.plane(0.18, 0.92, silkMat); sleeveL.position.set(-0.36, 0.16, 0.1); sleeveL.rotation.z = -0.05; shen.add(sleeveL);
      var sleeveR = K.plane(0.18, 0.92, silkMat); sleeveR.position.set(0.36, 0.16, 0.1); sleeveR.rotation.z = 0.05; shen.add(sleeveR);
      var neck = K.cyl(0.06, 0.07, 0.12, shenSkin, 8); neck.position.y = 1.42; shen.add(neck);
      var head = K.sphere(0.155, shenSkin, 14); head.position.y = 1.66; shen.add(head);
      var shenFace = K.plane(0.25, 0.29, K.std(0xffffff, { map: shenFaceTex, roughness: 0.82, emissive: 0x3a2820, emissiveIntensity: 0.4 }));
      shenFace.position.set(0, 1.515, 0.15); shen.add(shenFace);
      var shenHairBack = K.sphere(0.162, shenHair, 12); shenHairBack.scale.set(1.05, 0.92, 1.0); shenHairBack.position.set(0, 1.69, -0.045); shen.add(shenHairBack);
      var shenBunL = K.sphere(0.07, shenHair, 10); shenBunL.position.set(-0.145, 1.72, -0.03); shen.add(shenBunL);
      var shenBunR = K.sphere(0.07, shenHair, 10); shenBunR.position.set(0.145, 1.72, -0.03); shen.add(shenBunR);
      var shenBunB = K.sphere(0.08, shenHair, 10); shenBunB.position.set(0, 1.7, -0.16); shen.add(shenBunB);
      // 凤冠
      var crownBand = K.cyl(0.15, 0.17, 0.1, robeGold, 14); crownBand.position.y = 1.78; shen.add(crownBand);
      var crownCrest = K.box(0.26, 0.17, 0.04, robeGold); crownCrest.position.set(0, 1.86, 0.13); shen.add(crownCrest);
      var crownGemC = K.sphere(0.036, K.std(0xb21f1a, { roughness: 0.35, emissive: 0x5a0c08, emissiveIntensity: 0.55 }), 10);
      crownGemC.position.set(0, 1.94, 0.155); shen.add(crownGemC);
      var crownGemL = K.sphere(0.028, K.std(0x2a9d94, { roughness: 0.35, emissive: 0x0c3a38, emissiveIntensity: 0.5 }), 10);
      crownGemL.position.set(-0.09, 1.91, 0.155); shen.add(crownGemL);
      var crownGemR = crownGemL.clone(); crownGemR.position.x = 0.09; shen.add(crownGemR);
      var wingL = K.box(0.05, 0.24, 0.03, robeGold); wingL.position.set(-0.21, 1.84, 0.04); wingL.rotation.z = 0.5; shen.add(wingL);
      var wingR = K.box(0.05, 0.24, 0.03, robeGold); wingR.position.set(0.21, 1.84, 0.04); wingR.rotation.z = -0.5; shen.add(wingR);
      for (var pj = 0; pj < 5; pj++) {
        var pearl = K.sphere(0.026, brassBright, 8);
        pearl.position.set((pj - 2) * 0.085, 1.99 - Math.abs(pj - 2) * 0.018, 0.11);
        shen.add(pearl);
      }
      var tasselL = K.cyl(0.012, 0.012, 0.26, brassBright, 6); tasselL.position.set(-0.19, 1.5, 0.07); shen.add(tasselL);
      var tasselR = K.cyl(0.012, 0.012, 0.26, brassBright, 6); tasselR.position.set(0.19, 1.5, 0.07); shen.add(tasselR);

      /* ---------- 台口四角浅槽 + 镇台机关锚点 ---------- */
      var cornersRoot = new T.Group(); W.add(cornersRoot);
      var inlayMat = K.std(0x6e5524, { metalness: 0.4, roughness: 0.55, emissive: 0x1c1406, emissiveIntensity: 0.3 });
      var inlayF = K.box(7.2, 0.012, 0.05, inlayMat); inlayF.position.set(0, STAGE_Y + 0.006, -2.85); cornersRoot.add(inlayF);
      var inlayB = K.box(7.2, 0.012, 0.05, inlayMat); inlayB.position.set(0, STAGE_Y + 0.006, -5.05); cornersRoot.add(inlayB);
      var inlayL = K.box(0.05, 0.012, 2.2, inlayMat); inlayL.position.set(-3.6, STAGE_Y + 0.006, -3.95); cornersRoot.add(inlayL);
      var inlayR = K.box(0.05, 0.012, 2.2, inlayMat); inlayR.position.set(3.6, STAGE_Y + 0.006, -3.95); cornersRoot.add(inlayR);
      ctx.reg('o_t7_corners', cornersRoot, { anchor: [-2.2, 0.95, -3.5], radius: 3.2 });

      var slotRoot = new T.Group(); W.add(slotRoot);
      var slotDefs = [
        { key: 'zq', x: -3.6, z: -2.85, char: '簪' },
        { key: 'yq', x: 3.6, z: -2.85, char: '衣' },
        { key: 'zh', x: -3.6, z: -5.05, char: '本' },
        { key: 'yh', x: 3.6, z: -5.05, char: '票' }
      ];
      var slotItems = [];
      var frameMat = K.std(GOLD, { metalness: 0.5, roughness: 0.48, emissive: 0x241a08, emissiveIntensity: 0.35 });
      var tealMat = K.std(0x2a9d94, { metalness: 0.45, roughness: 0.38, emissive: 0x0c3a38, emissiveIntensity: 0.45 });
      var pearlMat = K.std(0xf2ead8, { roughness: 0.3, emissive: 0x3a362c, emissiveIntensity: 0.4 });
      for (var sdi = 0; sdi < slotDefs.length; sdi++) {
        var sd = slotDefs[sdi];
        var sg = new T.Group(); sg.position.set(sd.x, STAGE_Y, sd.z); slotRoot.add(sg);
        var plate = K.ground(0.68, 0.68, K.std(0x1a1412, { roughness: 0.8 })); plate.position.y = 0.012; sg.add(plate);
        var bF = K.box(0.74, 0.02, 0.045, frameMat); bF.position.set(0, 0.008, -0.34); sg.add(bF);
        var bB = K.box(0.74, 0.02, 0.045, frameMat); bB.position.set(0, 0.008, 0.34); sg.add(bB);
        var bL = K.box(0.045, 0.02, 0.74, frameMat); bL.position.set(-0.34, 0.008, 0); sg.add(bL);
        var bR = K.box(0.045, 0.02, 0.74, frameMat); bR.position.set(0.34, 0.008, 0); sg.add(bR);
        var glyph = K.ground(0.42, 0.42, K.std(0xffffff, {
          map: K.textTex('nt_t7_slot_' + sd.key, sd.char, {
            w: 128, h: 128, bg: '#181010', color: '#e0b45a', fontSize: 80, pad: 10,
            border: '#6a4a1a', borderWidth: 5, font: FONT
          }),
          roughness: 0.85, emissive: 0x2a1d08, emissiveIntensity: 0.4
        }));
        glyph.position.y = 0.02; sg.add(glyph);

        var sGlowMat = K.basic(0xffd98a, { map: goldGlowTex, transparent: true, opacity: 0, depthWrite: false });
        var sGlow = new T.Mesh(new T.PlaneGeometry(1.25, 1.25), sGlowMat);
        sGlow.rotation.x = -Math.PI / 2; sGlow.position.y = 0.028; sg.add(sGlow);

        var pg = new T.Group(); pg.position.y = 0.02; pg.visible = false; sg.add(pg);
        if (sd.key === 'zq') {
          var pin = K.cyl(0.016, 0.016, 0.46, brassBright, 8); pin.rotation.z = -Math.PI / 2; pin.position.set(-0.23, 0.11, -0.03); pg.add(pin);
          var dome = K.sphere(0.13, tealMat, 12); dome.scale.set(1, 0.62, 0.85); dome.position.set(0, 0.16, 0.02); pg.add(dome);
          var band = K.cyl(0.135, 0.14, 0.05, brassBright, 12); band.position.set(0, 0.1, 0.02); pg.add(band);
          for (var fj = -2; fj <= 2; fj++) {
            var feather = K.sphere(0.032, tealMat, 8);
            feather.position.set(fj * 0.055, 0.2 + (2 - Math.abs(fj)) * 0.026, 0.11 - Math.abs(fj) * 0.02);
            pg.add(feather);
          }
          var dropL = K.sphere(0.032, pearlMat, 8); dropL.position.set(-0.14, 0.1, 0.1); pg.add(dropL);
          var dropR = K.sphere(0.032, pearlMat, 8); dropR.position.set(0.14, 0.1, 0.1); pg.add(dropR);
        } else if (sd.key === 'yq') {
          var folded = K.box(0.42, 0.09, 0.32, K.std(0xa8201a, { map: K.texLib.redPaper(), roughness: 0.72, emissive: 0x2a0605, emissiveIntensity: 0.35 }));
          folded.position.y = 0.02; pg.add(folded);
          var folded2 = K.box(0.36, 0.06, 0.27, K.std(0xf2ece2, { roughness: 0.85 }));
          folded2.position.set(0.02, 0.11, 0); pg.add(folded2);
          var sash = K.box(0.09, 0.02, 0.3, brass); sash.position.set(-0.09, 0.17, 0); pg.add(sash);
          var silkTail = K.box(0.16, 0.015, 0.32, silkMat); silkTail.position.set(0.16, 0.03, 0.05); silkTail.rotation.y = 0.4; pg.add(silkTail);
          var bflyMat = K.basic(0xffffff, { map: bflyTex, transparent: true, depthWrite: false, side: T.DoubleSide });
          var bfly1 = K.ground(0.17, 0.17, bflyMat); bfly1.position.set(-0.07, 0.185, 0.01); bfly1.rotation.y = 0.4; pg.add(bfly1);
          var bfly2 = K.ground(0.14, 0.14, bflyMat); bfly2.position.set(0.09, 0.19, -0.04); bfly2.rotation.y = -0.5; pg.add(bfly2);
        } else if (sd.key === 'zh') {
          var bookCover = K.std(0x4a2c18, { map: K.texLib.wood(), roughness: 0.8 });
          var pagesMat = K.std(0xe6dcc2, { roughness: 0.9 });
          var book1 = K.box(0.34, 0.025, 0.26, bookCover); book1.position.y = 0.02; pg.add(book1);
          var page1 = K.box(0.32, 0.035, 0.24, pagesMat); page1.position.set(0.005, 0.045, 0); pg.add(page1);
          var book2 = K.box(0.34, 0.02, 0.26, bookCover); book2.position.y = 0.08; pg.add(book2);
          var title = K.ground(0.075, 0.21, K.std(0xffffff, {
            map: K.textTex('nt_t7_book', '目连救母', {
              w: 64, h: 192, bg: '#2c1a10', color: '#e2c06a', vertical: true, fontSize: 36, pad: 8,
              border: '#7a5a22', borderWidth: 2, font: FONT
            }),
            roughness: 0.85, emissive: 0x241a0a, emissiveIntensity: 0.35
          }));
          title.position.set(0, 0.102, 0.005); pg.add(title);
          pg.rotation.y = 0.22;
        } else {
          var ticket = K.ground(0.4, 0.21, K.std(0xffffff, {
            map: ticketTex, roughness: 0.82, emissive: 0x2a2210, emissiveIntensity: 0.35, side: T.DoubleSide
          }));
          ticket.position.y = 0.03; pg.add(ticket);
          var seal = K.box(0.06, 0.05, 0.06, lacquer); seal.position.set(0.18, 0.02, 0.08); pg.add(seal);
          pg.rotation.y = 0.18;
        }
        slotItems.push({ glowMat: sGlowMat, propGroup: pg, phase: sdi * 1.3 });
      }
      ctx.reg('o_t7_marks', slotRoot, { anchor: [-3.85, 0.55, -2.75], radius: 2.2 });

      /* ---------- 满台脚灯（六盏） ---------- */
      var lightsRoot = new T.Group(); W.add(lightsRoot);
      var lampX = [-3.3, -1.98, -0.66, 0.66, 1.98, 3.3];
      var FOOT_INIT = [0, 1, 1, 0, 1, 0];
      var footItems = [];
      for (var fi = 0; fi < 6; fi++) {
        var fg = new T.Group(); fg.position.set(lampX[fi], STAGE_Y, -2.58); lightsRoot.add(fg);
        var bowl = K.cyl(0.16, 0.11, 0.15, brass, 12); fg.add(bowl);
        var bowlRim = new T.Mesh(new T.TorusGeometry(0.16, 0.022, 6, 16), brass);
        bowlRim.rotation.x = Math.PI / 2; bowlRim.position.y = 0.15; fg.add(bowlRim);
        var glassMat = K.std(0xffe6bc, {
          roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.66,
          emissive: 0xffcf8a, emissiveIntensity: 0.08
        });
        var glass = K.cyl(0.085, 0.098, 0.19, glassMat, 10); glass.position.y = 0.09; fg.add(glass);
        var fCoreMat = K.basic(0xffe2b0, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
        var fCore = new T.Mesh(new T.PlaneGeometry(0.66, 0.66), fCoreMat);
        fCore.position.set(0, 0.26, 0.12); fg.add(fCore);
        var fGlowMat = K.basic(0xffd99c, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
        var fGlow = new T.Mesh(new T.PlaneGeometry(1.45, 1.45), fGlowMat);
        fGlow.rotation.x = -Math.PI / 2; fGlow.position.set(0, 0.03, 0.25); fg.add(fGlow);
        footItems.push({ glassMat: glassMat, coreMat: fCoreMat, glowMat: fGlowMat, cur: 0, phase: fi * 1.37 });
      }
      ctx.reg('o_t7_stagelights', lightsRoot, { anchor: [3.05, 0.6, -2.45], radius: 2.8 });

      /* ---------- 脸谱架（满台灯亮后显形） ---------- */
      var maskGroup = new T.Group(); maskGroup.position.set(4.25, STAGE_Y, -3.55); W.add(maskGroup);
      var mBase = K.box(0.7, 0.08, 0.46, darkWood); maskGroup.add(mBase);
      var mBase2 = K.box(0.56, 0.06, 0.34, redWood); mBase2.position.y = 0.08; maskGroup.add(mBase2);
      var mPost = K.box(0.11, 1.55, 0.11, redWood); mPost.position.set(0, 0.08, 0); maskGroup.add(mPost);
      var mPostGold = K.box(0.14, 0.07, 0.14, brass); mPostGold.position.set(0, 0.16, 0); maskGroup.add(mPostGold);
      var mTop = K.sphere(0.07, brass, 10); mTop.position.set(0, 1.66, 0); maskGroup.add(mTop);
      var mBar = K.box(0.78, 0.09, 0.12, redWood); mBar.position.set(0, 1.28, 0); maskGroup.add(mBar);
      var mBarCapL = K.box(0.08, 0.14, 0.16, brass); mBarCapL.position.set(-0.39, 1.25, 0); maskGroup.add(mBarCapL);
      var mBarCapR = K.box(0.08, 0.14, 0.16, brass); mBarCapR.position.set(0.39, 1.25, 0); maskGroup.add(mBarCapR);
      var mBoard = K.box(0.84, 0.98, 0.06, K.std(0x241812, { map: K.texLib.wood(), roughness: 0.82 }));
      mBoard.position.set(0, 0.62, 0.1); maskGroup.add(mBoard);
      var mBoardTrim = K.box(0.9, 0.05, 0.09, brass); mBoardTrim.position.set(0, 0.13, 0.1); maskGroup.add(mBoardTrim);
      var maskFaceMat = K.std(0xffffff, { map: maskTex, roughness: 0.72, emissive: 0x2a0c0a, emissiveIntensity: 0.32 });
      var mMask = K.plane(0.7, 0.82, maskFaceMat); mMask.position.set(0, 0.72, 0.136); maskGroup.add(mMask);
      var talismanMat = K.std(0xffffff, { map: talismanTex, roughness: 0.85, transparent: true, opacity: 1, depthWrite: false, emissive: 0x2a2410, emissiveIntensity: 0.35 });
      var talisman = K.plane(0.38, 0.46, talismanMat); talisman.position.set(0, 0.92, 0.148); maskGroup.add(talisman);
      var paintMat = K.std(0xffffff, { map: paintTex, roughness: 0.72, transparent: true, opacity: 0, depthWrite: false, emissive: 0x3a0a08, emissiveIntensity: 0.4 });
      var paintOverlay = K.plane(0.38, 0.46, paintMat); paintOverlay.position.set(0, 0.92, 0.154); maskGroup.add(paintOverlay);
      var eyeGlowMat = K.basic(0xffb090, { map: redGlowTex, transparent: true, opacity: 0, depthWrite: false });
      var eyeL = new T.Mesh(new T.PlaneGeometry(0.17, 0.17), eyeGlowMat); eyeL.position.set(-0.105, 0.73, 0.162); maskGroup.add(eyeL);
      var eyeR = new T.Mesh(new T.PlaneGeometry(0.17, 0.17), eyeGlowMat); eyeR.position.set(0.105, 0.73, 0.162); maskGroup.add(eyeR);
      ctx.reg('o_t7_mask', maskGroup, { anchor: [4.15, 1.1, -3.0], radius: 2.2 });

      /* ---------- 大锣（台左悬锣） ---------- */
      var gongRoot = new T.Group(); W.add(gongRoot);
      var gPostL = K.box(0.11, 2.34, 0.11, redWood); gPostL.position.set(-2.25, STAGE_Y, -3.95); gongRoot.add(gPostL);
      var gPostR = K.box(0.11, 2.34, 0.11, redWood); gPostR.position.set(-0.65, STAGE_Y, -3.95); gongRoot.add(gPostR);
      var gFootL = K.box(0.42, 0.09, 0.4, darkWood); gFootL.position.set(-2.25, STAGE_Y, -3.95); gongRoot.add(gFootL);
      var gFootR = K.box(0.42, 0.09, 0.4, darkWood); gFootR.position.set(-0.65, STAGE_Y, -3.95); gongRoot.add(gFootR);
      var gBeam = K.box(1.92, 0.14, 0.15, redWood); gBeam.position.set(-1.45, STAGE_Y + 2.22, -3.95); gongRoot.add(gBeam);
      var gCapL = K.box(0.12, 0.18, 0.19, brass); gCapL.position.set(-2.42, STAGE_Y + 2.2, -3.95); gongRoot.add(gCapL);
      var gCapR = K.box(0.12, 0.18, 0.19, brass); gCapR.position.set(-0.48, STAGE_Y + 2.2, -3.95); gongRoot.add(gCapR);

      var gongPivot = new T.Group(); gongPivot.position.set(-1.45, STAGE_Y + 2.24, -3.95); gongRoot.add(gongPivot);
      var gCord = K.cyl(0.014, 0.014, 0.4, K.std(0x3a2a1c, { roughness: 0.9 }), 6); gCord.position.y = -0.4; gongPivot.add(gCord);
      var gongMat = K.std(0x9a844e, { metalness: 0.55, roughness: 0.52, emissive: 0x241c0a, emissiveIntensity: 0.2 });
      var gongBody = new T.Mesh(new T.CylinderGeometry(0.48, 0.48, 0.055, 28), gongMat);
      gongBody.rotation.x = Math.PI / 2; gongBody.position.set(0, -0.86, 0); gongPivot.add(gongBody);
      var gongRim = new T.Mesh(new T.TorusGeometry(0.48, 0.035, 8, 28), brass);
      gongRim.position.set(0, -0.86, 0.01); gongPivot.add(gongRim);
      var gongBoss = K.sphere(0.12, brassBright, 14); gongBoss.scale.set(1, 1, 0.55); gongBoss.position.set(0, -0.86, 0.06); gongPivot.add(gongBoss);
      for (var gj = 0; gj < 8; gj++) {
        var ga = gj * Math.PI / 4 + 0.39;
        var stud = K.sphere(0.035, brass, 8);
        stud.position.set(Math.cos(ga) * 0.35, -0.86 + Math.sin(ga) * 0.35, 0.04);
        gongPivot.add(stud);
      }
      var ribL = K.box(0.05, 0.34, 0.02, lacquer); ribL.position.set(-0.07, -0.72, 0.03); gongPivot.add(ribL);
      var ribR = K.box(0.05, 0.34, 0.02, lacquer); ribR.position.set(0.07, -0.72, 0.03); gongPivot.add(ribR);

      var gongGlowMat = K.basic(0xffdf9a, { map: goldGlowTex, transparent: true, opacity: 0, depthWrite: false });
      var gongGlow = new T.Mesh(new T.PlaneGeometry(1.9, 1.9), gongGlowMat);
      gongGlow.position.set(0, -0.86, -0.05); gongPivot.add(gongGlow);
      var gongRings = [];
      for (var gri = 0; gri < 2; gri++) {
        var grMat = K.basic(0xffe8b0, { map: ringTex, transparent: true, opacity: 0, depthWrite: false });
        var grMesh = new T.Mesh(new T.PlaneGeometry(1.0, 1.0), grMat);
        grMesh.position.set(0, -0.86, 0.09); grMesh.visible = false; gongPivot.add(grMesh);
        gongRings.push({ mesh: grMesh, mat: grMat });
      }
      ctx.reg('o_t7_gong', gongRoot, { anchor: [-1.1, 1.7, -3.4], radius: 2.2 });

      /* ---------- 台下看客席（四排纸扎 + 前排四把空椅） ---------- */
      var audienceRoot = new T.Group(); W.add(audienceRoot);
      var effigyBodyMats = [
        K.std(0xc8b694, { roughness: 0.94, emissive: 0x1c1810, emissiveIntensity: 0.3 }),
        K.std(0x9a463a, { roughness: 0.92, emissive: 0x1c0c0a, emissiveIntensity: 0.3 }),
        K.std(0xaba598, { roughness: 0.94, emissive: 0x181816, emissiveIntensity: 0.3 })
      ];
      var effigyCollarMat = K.std(0xa8231d, { roughness: 0.86, emissive: 0x2a0605, emissiveIntensity: 0.32 });
      var effigyHairMat = K.std(0x181412, { roughness: 0.95 });
      var effigyFaceMat = K.std(0xffffff, { map: paperFaceTex, roughness: 0.88, emissive: 0xfff2dd, emissiveIntensity: 0.38 });
      var clapRecords = [];
      var limbGeo = new T.BoxGeometry(0.058, 0.24, 0.058);
      limbGeo.translate(0, -0.12, 0);

      function makeEffigy(x, y, z, variant, phase, filled) {
        var fig = new T.Group();
        fig.position.set(x, y, z);
        var bMat = effigyBodyMats[variant % effigyBodyMats.length];
        var body = K.cyl(0.115, 0.17, 0.34, bMat, 8); fig.add(body);
        var collar = K.cyl(0.085, 0.108, 0.055, effigyCollarMat, 8); collar.position.y = 0.335; fig.add(collar);
        var head = K.sphere(0.128, effigyFaceMat, 10); head.position.y = 0.475; fig.add(head);
        var hair = K.sphere(0.133, effigyHairMat, 10); hair.scale.set(1.04, 0.62, 1.04); hair.position.set(0, 0.548, -0.016); fig.add(hair);
        var bun = K.sphere(0.048, effigyHairMat, 8); bun.position.set(0, 0.595, -0.085); fig.add(bun);
        var armL = new T.Group(); armL.position.set(-0.135, 0.315, 0.02); fig.add(armL);
        var armLMesh = new T.Mesh(limbGeo, bMat); armLMesh.rotation.x = -1.32; armL.add(armLMesh);
        var armR = new T.Group(); armR.position.set(0.135, 0.315, 0.02); fig.add(armR);
        var armRMesh = new T.Mesh(limbGeo, bMat); armRMesh.rotation.x = -1.32; armR.add(armRMesh);
        fig.visible = !filled;
        W.add(fig);
        clapRecords.push({ group: fig, armL: armL, armR: armR, phase: phase, baseY: y, filled: !!filled });
        return fig;
      }

      var seatCols = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
      var rowZs = [-0.1, 0.8, 1.7, 2.6];
      var benchMat = K.std(0x3a2a1c, { roughness: 0.88 });
      var benchTopMat = K.std(0x4a3524, { roughness: 0.85 });
      // 后三排长凳
      for (var rr = 1; rr < rowZs.length; rr++) {
        var rz = rowZs[rr];
        var bench = K.box(7.25, 0.34, 0.36, benchMat); bench.position.set(0, 0, rz + 0.04); audienceRoot.add(bench);
        var benchTop = K.box(7.3, 0.05, 0.4, benchTopMat); benchTop.position.set(0, 0.34, rz + 0.04); audienceRoot.add(benchTop);
      }
      // 前排两段长凳（中间留给四把太师椅）
      var fBenchL = K.box(1.78, 0.34, 0.36, benchMat); fBenchL.position.set(-2.72, 0, rowZs[0] + 0.04); audienceRoot.add(fBenchL);
      var fBenchTopL = K.box(1.82, 0.05, 0.4, benchTopMat); fBenchTopL.position.set(-2.72, 0.34, rowZs[0] + 0.04); audienceRoot.add(fBenchTopL);
      var fBenchR = K.box(1.78, 0.34, 0.36, benchMat); fBenchR.position.set(2.72, 0, rowZs[0] + 0.04); audienceRoot.add(fBenchR);
      var fBenchTopR = K.box(1.82, 0.05, 0.4, benchTopMat); fBenchTopR.position.set(2.72, 0.34, rowZs[0] + 0.04); audienceRoot.add(fBenchTopR);

      for (var ri = 0; ri < rowZs.length; ri++) {
        for (var ci = 0; ci < seatCols.length; ci++) {
          if (ri === 0 && ci >= 2 && ci <= 5) continue;
          makeEffigy(seatCols[ci], 0.39, rowZs[ri] - 0.02, ri + ci, ri * 0.9 + ci * 0.55, false);
        }
      }

      // 四把空椅（椅背朝台口，内侧刻“天字四号”，朝南可见）
      var chairXs = [-1.5, -0.5, 0.5, 1.5];
      var chairWood = K.std(0x8a1e16, { roughness: 0.6, metalness: 0.05, emissive: 0x280806, emissiveIntensity: 0.42 });
      var chairTrim = K.std(GOLD, { metalness: 0.5, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.4 });
      var seatTagMat = K.std(0xffffff, {
        map: K.textTex('nt_t7_seattag', '天字四号', {
          w: 192, h: 72, bg: '#d9c9a2', color: '#3a1410', fontSize: 40,
          border: '#7a1a14', borderWidth: 3, font: FONT
        }),
        roughness: 0.9, emissive: 0x2a2214, emissiveIntensity: 0.55
      });
      var chairRecords = [];
      for (var chi = 0; chi < chairXs.length; chi++) {
        var cx = chairXs[chi];
        var cg = new T.Group(); cg.position.set(cx, 0, -0.1); audienceRoot.add(cg);
        var seat = K.box(0.54, 0.08, 0.48, chairWood); seat.position.y = 0.4; cg.add(seat);
        for (var sx = -1; sx <= 1; sx += 2) {
          for (var sz = -1; sz <= 1; sz += 2) {
            var leg = K.box(0.06, 0.4, 0.06, chairWood); leg.position.set(sx * 0.21, 0, sz * 0.18); cg.add(leg);
          }
        }
        var cArmL = K.box(0.065, 0.065, 0.46, chairWood); cArmL.position.set(-0.255, 0.64, 0.01); cg.add(cArmL);
        var cArmR = K.box(0.065, 0.065, 0.46, chairWood); cArmR.position.set(0.255, 0.64, 0.01); cg.add(cArmR);
        var cPostFL = K.box(0.06, 0.18, 0.06, chairWood); cPostFL.position.set(-0.255, 0.46, 0.2); cg.add(cPostFL);
        var cPostFR = K.box(0.06, 0.18, 0.06, chairWood); cPostFR.position.set(0.255, 0.46, 0.2); cg.add(cPostFR);
        var cPostBL = K.box(0.06, 0.18, 0.06, chairWood); cPostBL.position.set(-0.255, 0.46, -0.2); cg.add(cPostBL);
        var cPostBR = K.box(0.06, 0.18, 0.06, chairWood); cPostBR.position.set(0.255, 0.46, -0.2); cg.add(cPostBR);
        var backPostL = K.box(0.065, 0.56, 0.065, chairWood); backPostL.position.set(-0.22, 0.46, -0.205); cg.add(backPostL);
        var backPostR = K.box(0.065, 0.56, 0.065, chairWood); backPostR.position.set(0.22, 0.46, -0.205); cg.add(backPostR);
        var splat = K.box(0.4, 0.4, 0.055, chairWood); splat.position.set(0, 0.56, -0.205); cg.add(splat);
        var crest = K.box(0.6, 0.11, 0.09, chairTrim); crest.position.set(0, 0.99, -0.205); cg.add(crest);
        var crestRail = K.box(0.46, 0.055, 0.07, chairTrim); crestRail.position.set(0, 0.5, -0.2); cg.add(crestRail);
        var tag = K.plane(0.36, 0.135, seatTagMat); tag.position.set(0, 0.69, -0.174); cg.add(tag);
        var cGlowMat = K.basic(0xa9c8e8, { map: coldGlowTex, transparent: true, opacity: 0.08, depthWrite: false });
        var cGlow = new T.Mesh(new T.PlaneGeometry(0.98, 0.98), cGlowMat);
        cGlow.rotation.x = -Math.PI / 2; cGlow.position.set(0, 0.016, 0.02); cg.add(cGlow);
        chairRecords.push({ glowMat: cGlowMat });
        // 空椅坐满后的纸人（终幕时显形）
        makeEffigy(cx, 0.48, -0.08, chi + 1, 20 + chi * 1.1, true);
      }
      ctx.reg('o_t7_seats', audienceRoot, { anchor: [-3.75, 0.85, -0.25], radius: 2.3 });

      /* ---------- 水牌（封箱散戏） ---------- */
      var signRoot = new T.Group();
      signRoot.position.set(5.85, 0, -1.45);
      signRoot.rotation.y = -0.55;
      W.add(signRoot);
      var signFootL = K.box(0.08, 0.44, 0.34, darkWood); signFootL.position.set(-0.2, 0, 0); signRoot.add(signFootL);
      var signFootR = K.box(0.08, 0.44, 0.34, darkWood); signFootR.position.set(0.2, 0, 0); signRoot.add(signFootR);
      var signBoard = K.box(0.66, 1.14, 0.07, darkWood); signBoard.position.set(0, 0.42, 0); signRoot.add(signBoard);
      var signFaceA1 = K.plane(0.36, 0.76, K.std(0xffffff, {
        map: K.textTex('nt_t7_sign_a1', '今夜封箱', {
          w: 96, h: 256, bg: '#8c1c16', color: '#f0d27a', vertical: true, fontSize: 54, pad: 12,
          border: '#c9a24a', borderWidth: 4, font: FONT
        }),
        roughness: 0.85, emissive: 0x2a0a06, emissiveIntensity: 0.4
      }));
      signFaceA1.position.set(0, 0.62, 0.039); signRoot.add(signFaceA1);
      var signFaceA2 = K.plane(0.44, 0.13, K.std(0xffffff, {
        map: K.textTex('nt_t7_sign_a2', '目连救母', {
          w: 192, h: 56, bg: '#8c1c16', color: '#f0d27a', fontSize: 34, pad: 6,
          border: '#c9a24a', borderWidth: 3, font: FONT
        }),
        roughness: 0.85, emissive: 0x2a0a06, emissiveIntensity: 0.4
      }));
      signFaceA2.position.set(0, 0.47, 0.039); signRoot.add(signFaceA2);
      var signFaceB = K.plane(0.42, 0.86, K.std(0xffffff, {
        map: K.textTex('nt_t7_sign_b', '封箱散戏', {
          w: 112, h: 256, bg: '#6e1410', color: '#ffe08a', vertical: true, fontSize: 58, pad: 16,
          border: '#e2bd62', borderWidth: 5, font: FONT
        }),
        roughness: 0.85, emissive: 0x3a1408, emissiveIntensity: 0.5
      }));
      signFaceB.position.set(0, 0.54, 0.042); signFaceB.visible = false; signRoot.add(signFaceB);

      /* ---------- 西墙戏箱 ---------- */
      var trunk = K.box(0.75, 0.58, 1.1, redWood); trunk.position.set(-6.15, 0, -1.2); W.add(trunk);
      var trunkLid = K.box(0.8, 0.07, 1.16, darkWood); trunkLid.position.set(-6.15, 0.58, -1.2); W.add(trunkLid);
      var trunkBand1 = K.box(0.78, 0.62, 0.07, brass); trunkBand1.position.set(-6.15, 0, -1.58); W.add(trunkBand1);
      var trunkBand2 = K.box(0.78, 0.62, 0.07, brass); trunkBand2.position.set(-6.15, 0, -0.82); W.add(trunkBand2);
      var trunkLock = K.box(0.06, 0.16, 0.14, brass); trunkLock.position.set(-5.75, 0.42, -1.2); W.add(trunkLock);
      var trunk2 = K.box(0.58, 0.42, 0.86, darkWood); trunk2.position.set(-6.2, 0.65, -1.2); W.add(trunk2);
      var trunk2Band = K.box(0.6, 0.45, 0.06, brass); trunk2Band.position.set(-6.2, 0.65, -1.2); trunk2Band.rotation.y = Math.PI / 2; W.add(trunk2Band);

      /* ---------- 灯光 ---------- */
      var roomWarm = new T.PointLight(CANDLE, 0.86, 13, 1.7);
      roomWarm.position.set(0, 2.3, 1.8); W.add(roomWarm);
      var houseCold = new T.PointLight(0x7f93aa, 0.6, 12, 1.7);
      houseCold.position.set(0, 2.1, 4.2); W.add(houseCold);
      var curtainBack = new T.PointLight(0xcfdff0, 0, 8, 1.7);
      curtainBack.position.set(0, 1.9, -5.2); W.add(curtainBack);
      var stageWash = new T.PointLight(0xfff0d8, 0.14, 15, 1.6);
      stageWash.position.set(0, 3.0, -2.3); W.add(stageWash);
      var footBank = new T.PointLight(0xffdca8, 0, 12, 1.7);
      footBank.position.set(0, 1.25, -1.6); W.add(footBank);
      var maskLight = new T.PointLight(0xff6a3a, 0, 5, 1.8);
      maskLight.position.set(4.25, 1.25, -3.1); W.add(maskLight);
      var gongLight = new T.PointLight(GOLD_LIT, 0, 9, 1.7);
      gongLight.position.set(-1.45, 1.95, -3.1); W.add(gongLight);
      var dawnLight = new T.PointLight(0xffe0aa, 0, 13, 1.6);
      dawnLight.position.set(0, 1.5, 4.9); W.add(dawnLight);

      // 舞台暖金地光（终幕）
      var stageGoldGlowMat = K.basic(0xffe0a0, { map: goldGlowTex, transparent: true, opacity: 0, depthWrite: false });
      var stageGoldGlow = new T.Mesh(new T.PlaneGeometry(9.4, 2.8), stageGoldGlowMat);
      stageGoldGlow.rotation.x = -Math.PI / 2; stageGoldGlow.position.set(0, STAGE_Y + 0.016, -3.9); W.add(stageGoldGlow);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 64, mode: 'dust', color: 0xd8c8ac, size: 0.03, opacity: 0.14,
        area: { x: 0, z: 0, y: 2.0, w: 12, d: 10, h: 2.2 }
      });
      W.add(dust);
      var goldMotes = K.particles({
        count: 36, mode: 'dust', color: 0xffe0a0, size: 0.04, opacity: 0,
        area: { x: 0, z: -2.8, y: 0.6, w: 8, d: 2.6, h: 2.2 }
      });
      W.add(goldMotes);

      /* ---------- 状态钩子 ---------- */
      var cornersDone = false, lightsDone = false, maskDone = false, curtainCall = false;
      var prevCurtainCall = false, clapFired = false;
      var cornerE = 0, lightsE = 0, maskE = 0, callT = 0;

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        cornersDone = !!fl.t7_corners_done;
        lightsDone = !!fl.t7_lights_done;
        maskDone = !!fl.t7_mask_done;
        curtainCall = !!(fl.t7_curtain_call || state.phase === 'ended');
        if (curtainCall && !prevCurtainCall) { try { if (window.ESAudio) window.ESAudio.play('gong'); } catch (e) {} }
        prevCurtainCall = curtainCall;
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);
        cornerE += ((cornersDone ? 1 : 0) - cornerE) * Math.min(1, dt * 3.0);
        lightsE += ((lightsDone ? 1 : 0) - lightsE) * Math.min(1, dt * 2.0);
        maskE += ((maskDone ? 1 : 0) - maskE) * Math.min(1, dt * 3.0);
        if (curtainCall) callT += dt; else callT = 0;

        var callE = smooth(Math.min(1, callT / 0.8));
        var flare = curtainCall ? Math.exp(-callT * 2.2) * (1 + Math.sin(callT * 26) * 0.18) : 0;
        var curtainOpen = smooth((callT - 1.7) / 1.9);
        var clapE = smooth((callT - 5.6) / 1.3);
        if (!curtainCall) clapFired = false;
        else if (clapE > 0.02 && !clapFired) { clapFired = true; try { if (window.ESAudio) window.ESAudio.play('paper'); } catch (e2) {} }
        var fillE = smooth((callT - 6.2) / 1.7);
        var bow = smooth((callT - 9.7) / 0.9) * 0.34;
        var dawnE = smooth((callT - 11.1) / 1.8);

        /* 大幕 */
        curtL.position.x = -CURT_W / 2 - curtainOpen * 2.08;
        curtR.position.x = CURT_W / 2 + curtainOpen * 2.08;
        var cScale = 1 - curtainOpen * 0.84;
        curtL.scale.x = cScale;
        curtR.scale.x = cScale;
        var cOp = Math.min(1, 1 - lightsE * 0.28 + curtainOpen * 0.2);
        curtL.userData.setOpacity(cOp);
        curtR.userData.setOpacity(cOp);
        var cGlow = 0.34 + lightsE * 0.22 + maskE * 0.14 + callE * 0.3;
        curtL.userData.setGlow(cGlow);
        curtR.userData.setGlow(cGlow);
        var cAmp = 0.6 + lightsE * 0.9 + curtainOpen * 0.6 + flare * 0.8;
        curtL.userData.update(dt, t, cAmp);
        curtR.userData.update(dt, t + 0.7, cAmp);

        /* 沈浮生 */
        shen.rotation.x = bow + Math.sin(t * 1.1) * 0.006;
        shen.position.y = STAGE_Y + Math.sin(t * 1.5) * 0.006;
        sleeveL.rotation.z = -0.05 + Math.sin(t * 1.7) * 0.025 - bow * 0.1;
        sleeveR.rotation.z = 0.05 - Math.sin(t * 1.7 + 0.6) * 0.025 + bow * 0.1;
        shenGlowMat.opacity = lightsE * 0.32 + curtainOpen * 0.28 + callE * 0.2;
        curtainBack.intensity = lightsE * 0.85 + curtainOpen * 0.35 + callE * 0.3;

        /* 四角浅槽与信物 */
        for (var si = 0; si < slotItems.length; si++) {
          var sIt = slotItems[si];
          sIt.glowMat.opacity = cornerE * (1 - lightsE * 0.82) * (0.38 + 0.1 * Math.sin(t * 2.6 + sIt.phase));
          var showProp = cornerE > 0.14;
          sIt.propGroup.visible = showProp;
          if (showProp) {
            var pe = smooth((cornerE - 0.14) / 0.7);
            sIt.propGroup.position.y = 0.02 + pe * 0.03;
            var psc = 0.7 + pe * 0.3;
            sIt.propGroup.scale.set(psc, psc, psc);
          }
        }

        /* 满台脚灯 */
        var litSum = 0;
        for (var li = 0; li < footItems.length; li++) {
          var it = footItems[li];
          var target = lightsDone ? 1 : (FOOT_INIT[li] ? 0.32 : 0);
          it.cur += (target - it.cur) * Math.min(1, dt * 4.6);
          var flick = 0.94 + Math.sin(t * 8.3 + it.phase) * 0.05 + Math.sin(t * 17.1 + it.phase * 1.7) * 0.025;
          var lit = Math.max(0, it.cur) * flick + flare * 0.45;
          litSum += Math.min(1.2, lit);
          it.glassMat.emissiveIntensity = 0.08 + lit * 2.9;
          it.glassMat.opacity = 0.66 - Math.min(0.45, lit * 0.28);
          it.coreMat.opacity = Math.min(1, lit * 0.92);
          it.glowMat.opacity = Math.min(1, lit * 0.68);
        }
        footBank.intensity = litSum * 0.34 + flare * 0.5;

        /* 脸谱 */
        var tOp = Math.max(0, 1 - maskE * 1.15);
        talismanMat.opacity = tOp;
        talisman.visible = tOp > 0.02;
        paintMat.opacity = maskE;
        eyeGlowMat.opacity = maskE * (0.62 + 0.22 * Math.sin(t * 3.6));
        maskFaceMat.emissiveIntensity = 0.3 + maskE * 0.3 + callE * 0.22;
        maskLight.intensity = lightsE * 0.35 + maskE * (0.55 + 0.12 * Math.sin(t * 3.6)) + callE * 0.2;

        /* 大锣 */
        var ready = maskE;
        var callS = smooth(Math.min(1, callT / 0.7));
        gongPivot.rotation.z = Math.sin(t * 5.2) * 0.15 * callS * (0.55 + 0.45 * Math.exp(-callT * 0.35));
        gongMat.emissiveIntensity = 0.16 + ready * 0.42 + callS * 0.85;
        gongGlowMat.opacity = ready * (0.22 + 0.06 * Math.sin(t * 2.4)) + callS * 0.55;
        gongLight.intensity = ready * 0.26 + callS * (1.15 + 0.2 * Math.sin(t * 6.2)) + flare * 0.8;
        for (var gi = 0; gi < gongRings.length; gi++) {
          var rg = gongRings[gi];
          if (callS > 0.02) {
            var ph = ((callT * 0.72) + gi * 0.5) % 1;
            var rs = 0.4 + ph * 2.4;
            rg.mesh.scale.set(rs, rs, 1);
            rg.mat.opacity = (1 - ph) * 0.55 * callS;
            rg.mesh.visible = true;
          } else {
            rg.mesh.visible = false;
          }
        }
        stageGoldGlowMat.opacity = callS * (0.16 + 0.05 * Math.sin(t * 2.8));

        /* 纸扎看客与空椅 */
        effigyFaceMat.emissiveIntensity = 0.36 + lightsE * 0.24 + clapE * 0.42 + dawnE * 0.12;
        for (var ci2 = 0; ci2 < clapRecords.length; ci2++) {
          var rec = clapRecords[ci2];
          var sw = Math.sin(t * 10.5 + rec.phase);
          var amp = clapE * (0.42 + sw * 0.32);
          rec.armL.rotation.y = amp;
          rec.armR.rotation.y = -amp;
          rec.group.rotation.z = Math.sin(t * 5.2 + rec.phase) * 0.02 * clapE;
          if (rec.filled) {
            var showFilled = fillE > 0.02;
            rec.group.visible = showFilled;
            if (showFilled) {
              var fs = 0.72 + 0.28 * fillE;
              rec.group.scale.set(fs, fs, fs);
              rec.group.position.y = rec.baseY + (1 - fillE) * 0.08;
            }
          }
        }
        for (var chi2 = 0; chi2 < chairRecords.length; chi2++) {
          chairRecords[chi2].glowMat.opacity = 0.06 + lightsE * 0.12 + clapE * 0.26 + flare * 0.12;
        }

        /* 天亮：楼门敞开 + 水牌封箱散戏 */
        doorHingeL.rotation.y = 1.28 * dawnE;
        doorHingeR.rotation.y = -1.28 * dawnE;
        dawnGlowMat.opacity = dawnE * 0.92;
        dawnLight.intensity = dawnE * 1.55;
        signFaceA1.visible = dawnE < 0.5;
        signFaceA2.visible = dawnE < 0.5;
        signFaceB.visible = dawnE >= 0.5;

        /* 基础灯光呼吸 */
        roomWarm.intensity = 0.86 + Math.sin(t * 1.3) * 0.03 + lightsE * 0.14 + dawnE * 0.2;
        houseCold.intensity = 0.6 + Math.sin(t * 1.5 + 0.4) * 0.025 - dawnE * 0.28;
        stageWash.intensity = 0.14 + lightsE * 1.05 + callE * 0.55 + flare * 0.35;
        goldMotes.material.opacity = 0.04 + lightsE * 0.22 + callE * 0.34;

        dust.userData.update(dt);
        goldMotes.userData.update(dt);
      });
    }
  };
})(window);
