/**
 * scenes-t2.js — T2 后台 程序化场景（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t2
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;

  SCENES.t2 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 3.8, face: Math.PI },
    lighting: {
      hemiSky: 0x8a7866, hemiGround: 0x2b1c14, hemiIntensity: 0.82,
      ambColor: 0x9c8874, ambIntensity: 0.3,
      dirColor: 0x9aa8b8, dirIntensity: 0.42,
      bg: 0x0a0705, ringColor: GOLD_LIT
    },
    colliders: [
      { x: 0.8, z: -1.2, w: 2.25, d: 1.15 },    // 把场桌
      { x: -2.2, z: -5.15, w: 2.1, d: 0.45 },   // 把场水牌
      { x: -5.3, z: 4.1, r: 0.42 },             // 纸扎检场
      { x: 5.65, z: 1.5, w: 0.75, d: 1.9 },     // 戏服架
      { x: -3.9, z: 4.35, w: 1.15, d: 0.5 }     // 旧戏单木箱
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.85;

      /* ---------- 贴图 / 材质 ---------- */
      var floorMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.92 });
      var wallMat = K.std(0xffffff, { map: K.texLib.wallLattice(), roughness: 0.9 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.95 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var paperMat = K.std(0xd8c7a2, { roughness: 0.92 });
      var paperRobeMat = K.std(0xc9bda6, { roughness: 0.95, emissive: 0x18130d, emissiveIntensity: 0.35 });
      var hairMat = K.std(0x120d0b, { roughness: 0.9 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(13, 11, floorMat);
      W.add(floor);
      var rug = K.ground(3.8, 2.6, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      rug.position.set(0.4, 0.015, 1.1);
      W.add(rug);

      /* ---------- 墙体（南侧矮墙留「前厅」门洞，避免遮挡镜头） ---------- */
      var north = K.box(13.3, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, wallMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, wallMat); east.position.set(6.5, 0, 0); W.add(east);

      var southL = K.box(5.35, 1.15, 0.24, plasterMat); southL.position.set(-3.825, 0, 5.5); W.add(southL);
      var southR = K.box(5.35, 1.15, 0.24, plasterMat); southR.position.set(3.825, 0, 5.5); W.add(southR);
      var southCapL = K.box(5.35, 0.07, 0.3, darkWood); southCapL.position.set(-3.825, 1.15, 5.5); W.add(southCapL);
      var southCapR = K.box(5.35, 0.07, 0.3, darkWood); southCapR.position.set(3.825, 1.15, 5.5); W.add(southCapR);

      // 门洞立柱与地面门槛
      var hJambL = K.box(0.18, 2.0, 0.34, darkWood); hJambL.position.set(-1.14, 0, 5.36); W.add(hJambL);
      var hJambR = K.box(0.18, 2.0, 0.34, darkWood); hJambR.position.set(1.14, 0, 5.36); W.add(hJambR);
      var hThreshold = K.box(2.2, 0.05, 0.34, darkWood); hThreshold.position.set(0, 0, 5.36); W.add(hThreshold);
      // 「前厅」竖牌（朝镜头一侧）
      var hallSignGroup = new T.Group();
      hallSignGroup.position.set(1.14, 1.32, 5.54);
      var hallBoard = K.box(0.44, 0.98, 0.05, darkWood); hallBoard.position.set(0, -0.5, 0); hallSignGroup.add(hallBoard);
      var hallSign = K.plane(0.36, 0.9, K.std(0xffffff, {
        map: K.textTex('nt_t2_hall', '前厅', {
          w: 128, h: 256, bg: '#1c1110', color: '#e7c66a', fontSize: 54, vertical: true,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      hallSign.position.set(0, 0.01, 0.034);
      hallSignGroup.add(hallSign);
      W.add(hallSignGroup);

      // 墙裙
      var skirtN = K.box(13.1, 0.5, 0.12, darkWood); skirtN.position.set(0, 0, -5.38); W.add(skirtN);
      var skirtW = K.box(0.12, 0.5, 11.0, darkWood); skirtW.position.set(-6.38, 0, 0); W.add(skirtW);
      var skirtE = K.box(0.12, 0.5, 11.0, darkWood); skirtE.position.set(6.38, 0, 0); W.add(skirtE);
      var skirtSL = K.box(5.2, 0.45, 0.1, darkWood); skirtSL.position.set(-3.825, 0, 5.39); W.add(skirtSL);
      var skirtSR = K.box(5.2, 0.45, 0.1, darkWood); skirtSR.position.set(3.825, 0, 5.39); W.add(skirtSR);

      // 顶梁
      var beam = K.box(13.0, 0.16, 0.18, darkWood);
      beam.position.set(0, 2.56, -0.2);
      W.add(beam);

      // 吊灯笼（暖光主灯）
      var lanternPos = new T.Vector3(0.65, 2.05, -0.2);
      var lantern = K.lantern({ r: 0.22, cord: 0.34, intensity: 1.0 });
      lantern.position.copy(lanternPos);
      W.add(lantern);
      var warmLight = null;
      lantern.traverse(function (o) { if (o.isPointLight) warmLight = o; });
      // 后台暖色主光（照亮把场桌与守旧大幕）
      var roomWarm = new T.PointLight(0xffb463, 1.35, 12, 1.7);
      roomWarm.position.set(0.65, 2.18, -0.2);
      W.add(roomWarm);

      // 冷色补光
      var coldFill = new T.PointLight(0x6f8aa2, 0.42, 12, 1.7);
      coldFill.position.set(4.6, 2.3, 2.8);
      W.add(coldFill);

      // 北墙陈列补光（折子/墙签/水牌/大幕/妆房门）
      var northFill = new T.PointLight(0xffc27a, 0.55, 8, 1.7);
      northFill.position.set(0, 2.1, -3.3);
      W.add(northFill);

      // 纸扎检场角落冷补光
      var paperFill = new T.PointLight(0x8aa2b8, 0.58, 6.5, 1.7);
      paperFill.position.set(-3.9, 1.9, 3.0);
      W.add(paperFill);

      /* ---------- 折子戏码（北墙偏西） ---------- */
      var playbillTex = K.tex('nt_t2_playbill', 256, 340, function (c, w, h) {
        c.fillStyle = '#d4c199'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 70; i++) {
          c.fillStyle = 'rgba(110,84,48,' + (Math.random() * 0.14) + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 12, 1 + Math.random() * 5);
        }
        c.strokeStyle = '#8f1b15'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#7a1a14'; c.font = '700 34px "KaiTi","STKaiti",serif';
        c.fillText('折子戏码', w / 2, 48);
        c.fillStyle = '#32150e'; c.font = '700 23px "KaiTi","STKaiti",serif';
        c.fillText('今晚封箱戏码', w / 2, 92);
        c.fillStyle = '#8a6a2a'; c.font = '700 20px "KaiTi","STKaiti",serif';
        c.fillText('开锣  →  封箱', w / 2, 128);
        c.fillStyle = '#2c1410'; c.font = '700 27px "KaiTi","STKaiti",serif';
        c.fillText('开荤 → 滑油山', w / 2, 182);
        c.fillText('地狱变 → 救母', w / 2, 236);
        c.fillStyle = '#8f1b15'; c.font = '700 16px "KaiTi","STKaiti",serif';
        c.fillText('同春戏班 谨启', w / 2, 288);
        c.strokeStyle = '#a8241b'; c.lineWidth = 3; c.strokeRect(w - 66, h - 62, 38, 38);
      });
      var playbill = new T.Group();
      playbill.position.set(-5.65, 1.15, -5.36);
      var pbSheet = K.plane(0.86, 1.14, K.std(0xffffff, {
        map: playbillTex, roughness: 0.92, emissive: 0x20160c, emissiveIntensity: 0.45
      }));
      pbSheet.position.z = 0.04;
      playbill.add(pbSheet);
      var pbPinL = K.sphere(0.028, brass, 8); pbPinL.position.set(-0.33, 1.06, 0.06); playbill.add(pbPinL);
      var pbPinR = K.sphere(0.028, brass, 8); pbPinR.position.set(0.33, 1.06, 0.06); playbill.add(pbPinR);
      W.add(playbill);
      ctx.reg('o_t2_playbill', playbill, { offset: [0, 0.55, 0.25], radius: 2.1 });

      /* ---------- 检场墙签（北墙中偏西） ---------- */
      var signTex = K.tex('nt_t2_sign', 256, 340, function (c, w, h) {
        c.fillStyle = '#c8b389'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 70; i++) {
          c.fillStyle = 'rgba(100,76,44,' + (Math.random() * 0.13) + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 12, 1 + Math.random() * 5);
        }
        c.strokeStyle = '#6b2018'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#3a1610'; c.font = '700 38px "KaiTi","STKaiti",serif';
        c.fillText('检场四宝', w / 2, 54);
        c.strokeStyle = 'rgba(107,32,24,0.5)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(44, 86); c.lineTo(w - 44, 86); c.stroke();
        c.fillStyle = '#2c1410'; c.font = '700 27px "KaiTi","STKaiti",serif';
        c.fillText('醒木 · 镇场', w / 2, 128);
        c.fillText('折扇 · 引风', w / 2, 178);
        c.fillText('茶壶 · 润嗓', w / 2, 228);
        c.fillText('短剑 · 辟邪', w / 2, 278);
      });
      var signGroup = new T.Group();
      signGroup.position.set(-4.45, 1.15, -5.36);
      var sgSheet = K.plane(0.86, 1.14, K.std(0xffffff, {
        map: signTex, roughness: 0.92, emissive: 0x20160c, emissiveIntensity: 0.45
      }));
      sgSheet.position.z = 0.04;
      signGroup.add(sgSheet);
      var sgPinL = K.sphere(0.028, brass, 8); sgPinL.position.set(-0.33, 1.06, 0.06); signGroup.add(sgPinL);
      var sgPinR = K.sphere(0.028, brass, 8); sgPinR.position.set(0.33, 1.06, 0.06); signGroup.add(sgPinR);
      W.add(signGroup);
      ctx.reg('o_t2_sign', signGroup, { offset: [0, 0.55, 0.25], radius: 2.1 });

      /* ---------- 把场水牌（北墙偏西，四块戏牌） ---------- */
      var boardGroup = new T.Group();
      boardGroup.position.set(-2.2, 0, -5.34);
      W.add(boardGroup);

      var bBack = K.box(2.2, 2.36, 0.07, darkWood); bBack.position.set(0, 0.28, -0.03); boardGroup.add(bBack);
      var bPostL = K.box(0.12, 2.44, 0.14, redWood); bPostL.position.set(-1.12, 0.2, 0.01); boardGroup.add(bPostL);
      var bPostR = K.box(0.12, 2.44, 0.14, redWood); bPostR.position.set(1.12, 0.2, 0.01); boardGroup.add(bPostR);
      var bBarTop = K.box(2.34, 0.1, 0.16, redWood); bBarTop.position.set(0, 2.44, 0.03); boardGroup.add(bBarTop);
      var bLedge = K.box(2.14, 0.08, 0.18, darkWood); bLedge.position.set(0, 0.94, 0.08); boardGroup.add(bLedge);

      var plateIds = ['kaihun', 'huayou', 'diyu', 'jiumu'];
      var plateLabels = { kaihun: '开荤', huayou: '滑油山', diyu: '地狱变', jiumu: '救母' };
      var slotPositions = [-0.78, -0.26, 0.26, 0.78];
      var targetX = { kaihun: -0.78, huayou: -0.26, diyu: 0.26, jiumu: 0.78 };
      var scramble = ['diyu', 'kaihun', 'jiumu', 'huayou'];
      var plates = {};

      var cordMat = K.std(0x1c1410, { roughness: 0.72 });
      for (var pi = 0; pi < plateIds.length; pi++) {
        var pid = plateIds[pi];
        var slotIdx = scramble.indexOf(pid);
        var sx = slotPositions[slotIdx];
        var pg = new T.Group();
        pg.position.set(sx, 1.0, 0.1);
        var pBoard = K.box(0.38, 0.9, 0.04, K.std(0xd8c0a4, { map: K.texLib.wood(), roughness: 0.82 }));
        pg.add(pBoard);
        var pMat = K.std(0xffffff, {
          map: K.textTex('nt_t2_plate_' + pid, plateLabels[pid], {
            w: 96, h: 300, bg: '#2e1c10', color: '#f2d27a', vertical: true, fontSize: 48,
            pad: 10, border: '#9a7630', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
          }),
          roughness: 0.86, emissive: 0x4a3410, emissiveIntensity: 0.5
        });
        var pFace = K.plane(0.3, 0.8, pMat);
        pFace.position.set(0, 0.07, 0.026);
        pg.add(pFace);
        var pCord = K.cyl(0.008, 0.008, 0.54, cordMat, 5);
        pCord.position.y = 0.9;
        pg.add(pCord);
        var pRing = K.cyl(0.028, 0.028, 0.02, brass, 8);
        pRing.rotation.x = Math.PI / 2;
        pRing.position.set(0, 0.88, 0.03);
        pg.add(pRing);
        boardGroup.add(pg);
        plates[pid] = { group: pg, mat: pMat, startX: sx, targetX: targetX[pid], phase: pi * 1.4 };
      }
      var boardLight = new T.PointLight(CANDLE, 0.25, 4.8, 1.8);
      boardLight.position.set(-2.2, 1.75, -4.55);
      W.add(boardLight);
      ctx.reg('o_t2_board', boardGroup, { anchor: [-2.2, 0.3, -4.45], radius: 2.6 });

      /* ---------- 把场桌（检场四宝 + 抽屉 + 暗格） ---------- */
      var table = new T.Group();
      table.position.set(0.8, 0, -1.2);
      W.add(table);

      var legs = [[-0.92, -0.42], [0.92, -0.42], [-0.92, 0.42], [0.92, 0.42]];
      for (var li = 0; li < legs.length; li++) {
        var leg = K.box(0.1, 0.82, 0.1, darkWood);
        leg.position.set(legs[li][0], 0, legs[li][1]);
        table.add(leg);
      }
      var tBody = K.box(1.9, 0.32, 0.84, redWood); tBody.position.set(0, 0.5, 0); table.add(tBody);
      var tTop = K.box(2.14, 0.09, 1.04, darkWood); tTop.position.set(0, 0.82, 0); table.add(tTop);
      var tFrontTrim = K.box(1.76, 0.05, 0.04, brass); tFrontTrim.position.set(0, 0.78, 0.43); table.add(tFrontTrim);

      // 抽屉（p2_1 完成后滑出，露出朱红油彩）
      var drawerGroup = new T.Group();
      drawerGroup.position.set(-0.45, 0.62, 0.42);
      var dFront = K.box(0.8, 0.26, 0.06, redWood); dFront.position.set(0, -0.13, 0.02); drawerGroup.add(dFront);
      var dKnob = K.box(0.16, 0.035, 0.05, brass); dKnob.position.set(0, 0.0, 0.07); drawerGroup.add(dKnob);
      var dTray = K.box(0.74, 0.2, 0.46, darkWood); dTray.position.set(0, -0.13, -0.22); drawerGroup.add(dTray);
      var paintBox = K.box(0.3, 0.09, 0.2, K.std(0xb3261e, { roughness: 0.65, emissive: 0x5a0f0a, emissiveIntensity: 0.55 }));
      paintBox.position.set(-0.1, -0.04, -0.18);
      drawerGroup.add(paintBox);
      var paintLid = K.box(0.31, 0.025, 0.21, K.std(0xd8b55a, { metalness: 0.35, roughness: 0.5 }));
      paintLid.position.set(-0.1, 0.05, -0.18);
      drawerGroup.add(paintLid);
      var paintGlowMat = K.basic(CANDLE, { transparent: true, opacity: 0, depthWrite: false });
      var paintGlow = K.ground(0.72, 0.44, paintGlowMat);
      paintGlow.position.set(0, 0.015, -0.2);
      drawerGroup.add(paintGlow);
      table.add(drawerGroup);

      // 暗格（p2_2 完成后弹开，露出便笺）
      var secretPivot = new T.Group();
      secretPivot.position.set(0.14, 0.5, 0.43);
      var hatchPanel = K.box(0.64, 0.3, 0.05, redWood);
      hatchPanel.position.set(0.32, 0, 0);
      secretPivot.add(hatchPanel);
      var hatchTrim = K.box(0.56, 0.04, 0.02, brass);
      hatchTrim.position.set(0.32, 0.2, 0.035);
      secretPivot.add(hatchTrim);
      var hatchKnob = K.sphere(0.032, brass, 8);
      hatchKnob.position.set(0.32, 0.15, 0.04);
      secretPivot.add(hatchKnob);
      table.add(secretPivot);

      var secretVoid = K.plane(0.58, 0.26, K.std(0x0a0605, { roughness: 0.95 }));
      secretVoid.position.set(0.46, 0.52, 0.426);
      table.add(secretVoid);
      var secretNote = K.plane(0.44, 0.2, K.std(0xffffff, {
        map: K.textTex('nt_t2_note', ['开嗓前我明明还好好的，', '茶里有东西。'], {
          w: 256, h: 112, bg: '#d8c9a6', color: '#3a1c12', fontSize: 17, lineHeight: 34,
          border: '#8a6a2a', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.92, emissive: 0x2a1e0e, emissiveIntensity: 0.4
      }));
      secretNote.position.set(0.46, 0.55, 0.436);
      secretNote.rotation.z = -0.06;
      secretNote.visible = false;
      table.add(secretNote);

      // 桌面四宝
      var xingmu = K.box(0.16, 0.055, 0.1, K.std(0x1a100c, { roughness: 0.7 }));
      xingmu.position.set(-0.7, 0.915, 0.06);
      xingmu.rotation.y = 0.15;
      table.add(xingmu);
      var xingmuTop = K.box(0.12, 0.01, 0.07, brass); xingmuTop.position.set(-0.7, 0.972, 0.06); table.add(xingmuTop);

      var fanGroup = new T.Group();
      fanGroup.position.set(-0.16, 0.915, 0.1);
      fanGroup.rotation.y = 0.45;
      var fanPaper = K.box(0.38, 0.022, 0.075, paperMat); fanPaper.position.y = 0.02; fanGroup.add(fanPaper);
      var fanRibs = K.box(0.39, 0.012, 0.03, K.std(0x5a1c14, { roughness: 0.7 })); fanRibs.position.y = 0.006; fanGroup.add(fanRibs);
      var fanPin = K.sphere(0.022, brass, 8); fanPin.position.set(0.19, 0.035, 0); fanGroup.add(fanPin);
      table.add(fanGroup);

      var potMat = K.std(0x6b2a1c, { roughness: 0.55, metalness: 0.1 });
      var potBody = K.sphere(0.095, potMat, 12);
      potBody.scale.set(1, 0.9, 1);
      potBody.position.set(0.36, 1.005, 0.02);
      table.add(potBody);
      var potLid = K.sphere(0.03, potMat, 8); potLid.position.set(0.36, 1.1, 0.02); table.add(potLid);
      var potSpout = K.cyl(0.018, 0.026, 0.14, potMat, 6);
      potSpout.position.set(0.45, 1.01, 0.03);
      potSpout.rotation.z = -0.95;
      table.add(potSpout);
      var potHandle = K.box(0.03, 0.12, 0.03, potMat);
      potHandle.position.set(0.26, 0.95, 0.02);
      table.add(potHandle);

      var sword = new T.Group();
      sword.position.set(0.78, 0.915, 0.08);
      sword.rotation.y = -0.25;
      var bladeMat = K.std(0x9aa3a8, { metalness: 0.55, roughness: 0.4, emissive: 0x101416, emissiveIntensity: 0.3 });
      var blade = K.box(0.36, 0.02, 0.055, bladeMat); blade.position.y = 0.01; sword.add(blade);
      var guard = K.box(0.035, 0.035, 0.13, brass); guard.position.set(-0.18, 0.008, 0); sword.add(guard);
      var hilt = K.box(0.12, 0.035, 0.045, darkWood); hilt.position.set(-0.24, 0.006, 0); sword.add(hilt);
      table.add(sword);

      var tableShadow = K.blobShadow(2.6, 1.4, 0.36);
      tableShadow.position.y = 0.012;
      table.add(tableShadow);

      var hatchLight = new T.PointLight(CANDLE, 0, 3.6, 1.8);
      hatchLight.position.set(1.3, 0.72, -0.7);
      W.add(hatchLight);
      ctx.reg('o_t2_tools', table, { offset: [0, 1.05, 0.4], radius: 2.4 });

      /* ---------- 纸扎检场（西南角） ---------- */
      var paperGroup = new T.Group();
      paperGroup.position.set(-5.3, 0, 4.1);
      paperGroup.rotation.y = 0.85;
      W.add(paperGroup);

      var pShadow = K.blobShadow(1.15, 0.85, 0.32);
      pShadow.position.y = 0.012;
      paperGroup.add(pShadow);
      var footL = K.box(0.12, 0.08, 0.2, darkWood); footL.position.set(-0.1, 0, 0.04); paperGroup.add(footL);
      var footR = K.box(0.12, 0.08, 0.2, darkWood); footR.position.set(0.1, 0, 0.04); paperGroup.add(footR);

      var robe = K.cyl(0.16, 0.36, 1.06, paperRobeMat, 10);
      robe.position.y = 0.05;
      paperGroup.add(robe);
      var sash = K.cyl(0.215, 0.23, 0.09, K.std(0x8f1b15, { roughness: 0.85, emissive: 0x2a0605, emissiveIntensity: 0.35 }), 10);
      sash.position.y = 0.8;
      paperGroup.add(sash);
      var collarL = K.box(0.05, 0.3, 0.02, K.std(0x8f1b15, { roughness: 0.85 }));
      collarL.position.set(-0.06, 0.94, 0.155);
      collarL.rotation.z = -0.5;
      paperGroup.add(collarL);
      var collarR = K.box(0.05, 0.3, 0.02, K.std(0x8f1b15, { roughness: 0.85 }));
      collarR.position.set(0.06, 0.94, 0.155);
      collarR.rotation.z = 0.5;
      paperGroup.add(collarR);

      // 头（初始侧转，p2_2 后转向房间）
      var headGrp = new T.Group();
      headGrp.position.set(0, 1.17, 0.01);
      headGrp.rotation.y = 0.72;
      headGrp.rotation.z = 0.05;
      var neck = K.cyl(0.05, 0.06, 0.12, paperRobeMat, 8); neck.position.set(0, -0.02, 0); headGrp.add(neck);
      var headBall = K.sphere(0.16, paperMat, 14);
      headBall.scale.set(1, 1.16, 0.98);
      headBall.position.set(0, 0.17, 0);
      headGrp.add(headBall);
      var faceMat = K.std(0xe9e1cf, { roughness: 0.85, emissive: 0x2a261e, emissiveIntensity: 0.42 });
      var face = K.plane(0.2, 0.26, faceMat);
      face.position.set(0, 0.05, 0.148);
      headGrp.add(face);
      var hairCap = K.sphere(0.176, hairMat, 12);
      hairCap.scale.set(1.02, 1.05, 1.0);
      hairCap.position.set(0, 0.21, -0.06);
      headGrp.add(hairCap);
      var lockL = K.box(0.035, 0.25, 0.06, hairMat); lockL.position.set(-0.13, 0.03, 0.09); headGrp.add(lockL);
      var lockR = K.box(0.035, 0.25, 0.06, hairMat); lockR.position.set(0.13, 0.03, 0.09); headGrp.add(lockR);
      var bun = K.sphere(0.075, hairMat, 10); bun.position.set(0, 0.38, -0.09); headGrp.add(bun);
      var hairPin = K.cyl(0.01, 0.01, 0.24, brass, 6);
      hairPin.rotation.z = Math.PI / 2;
      hairPin.position.set(0, 0.39, -0.09);
      headGrp.add(hairPin);
      paperGroup.add(headGrp);

      // 双臂（抱戏单）
      var armL = new T.Group();
      armL.position.set(-0.24, 1.04, 0.02);
      armL.rotation.x = 1.12;
      armL.rotation.z = 0.16;
      var slL = K.cyl(0.06, 0.1, 0.6, paperRobeMat, 8); slL.position.y = 0.0; armL.add(slL);
      var handL = K.sphere(0.055, paperMat, 8); handL.position.y = 0.62; armL.add(handL);
      paperGroup.add(armL);

      var armR = new T.Group();
      armR.position.set(0.24, 1.04, 0.02);
      armR.rotation.x = 1.12;
      armR.rotation.z = -0.16;
      var slR = K.cyl(0.06, 0.1, 0.6, paperRobeMat, 8); slR.position.y = 0.0; armR.add(slR);
      var handR = K.sphere(0.055, paperMat, 8); handR.position.y = 0.62; armR.add(handR);
      paperGroup.add(armR);

      // 怀里一摞旧戏单
      var billStack = new T.Group();
      billStack.position.set(0, 0.96, 0.47);
      billStack.rotation.x = -0.14;
      billStack.rotation.z = 0.07;
      for (var bi = 0; bi < 3; bi++) {
        var sheet = K.box(0.34, 0.28, 0.015, paperMat);
        sheet.position.set(bi * 0.012, 0, bi * 0.018);
        sheet.rotation.z = (bi - 1) * 0.04;
        billStack.add(sheet);
      }
      var billLabel = K.plane(0.3, 0.24, K.std(0xffffff, {
        map: K.textTex('nt_t2_bill', ['封箱', '戏码'], {
          w: 160, h: 128, bg: '#d8c7a2', color: '#3a1c12', fontSize: 26, lineHeight: 44,
          border: '#8a6a2a', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.92, emissive: 0x1e150a, emissiveIntensity: 0.35
      }));
      billLabel.position.set(0, 0.02, 0.06);
      billStack.add(billLabel);
      paperGroup.add(billStack);

      ctx.reg('o_t2_paperman', paperGroup, { anchor: [-4.95, 1.25, 3.86], radius: 2.0 });

      /* ---------- 守旧大幕（北墙中部偏东） ---------- */
      var curtainGroup = new T.Group();
      curtainGroup.position.set(2.1, 0.12, -5.18);
      W.add(curtainGroup);
      var curtain = K.curtainRig({ w: 3.5, h: 2.6, layers: 2 });
      if (curtain.userData && curtain.userData.layers) {
        for (var cli = 0; cli < curtain.userData.layers.length; cli++) {
          var cmat = curtain.userData.layers[cli].mat;
          cmat.emissive.setHex(0x2a0a08);
          cmat.emissiveIntensity = cli === 0 ? 0.5 : 0.35;
        }
      }
      curtainGroup.add(curtain);
      var curtainFill = new T.PointLight(0xffb070, 0.5, 5, 1.8);
      curtainFill.position.set(2.1, 2.0, -4.1);
      W.add(curtainFill);
      var rod = K.cyl(0.04, 0.04, 3.86, darkWood, 8);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, 2.64, 0.02);
      curtainGroup.add(rod);
      var finialL = K.sphere(0.075, brass, 8); finialL.position.set(-1.92, 2.64, 0.02); curtainGroup.add(finialL);
      var finialR = K.sphere(0.075, brass, 8); finialR.position.set(1.92, 2.64, 0.02); curtainGroup.add(finialR);

      var stainTex = K.tex('nt_t2_curtain_stain', 512, 128, function (c, w, h) {
        for (var i = 0; i < 26; i++) {
          var x = 30 + Math.random() * (w - 60);
          var y = 72 + Math.random() * 40;
          var r = 10 + Math.random() * 26;
          var g = c.createRadialGradient(x, y, 2, x, y, r);
          g.addColorStop(0, 'rgba(58,10,8,0.62)');
          g.addColorStop(0.6, 'rgba(44,8,6,0.32)');
          g.addColorStop(1, 'rgba(36,8,6,0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        }
        for (var j = 0; j < 12; j++) {
          var sx = 40 + Math.random() * (w - 80);
          c.fillStyle = 'rgba(52,10,8,0.35)';
          c.fillRect(sx, 30 + Math.random() * 40, 4 + Math.random() * 7, 40 + Math.random() * 45);
        }
      });
      var stainMat = K.std(0xffffff, {
        map: stainTex, transparent: true, opacity: 0.78, roughness: 0.95,
        depthWrite: false, emissive: 0x1a0605, emissiveIntensity: 0.25
      });
      var stain = K.plane(2.9, 0.6, stainMat);
      stain.position.set(0.12, 0.05, 0.09);
      curtainGroup.add(stain);

      ctx.reg('o_t2_curtain', curtainGroup, { offset: [0, 1.25, 0.45], radius: 2.3 });

      /* ---------- 妆房门（北墙东端） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(5.35, 0, -5.34);
      W.add(doorGroup);

      var doorVoidMat = K.std(0x1a0f09, { roughness: 0.95, emissive: 0x3a2410, emissiveIntensity: 0.32 });
      var doorVoid = K.plane(1.5, 2.3, doorVoidMat);
      doorVoid.position.set(0, 0.02, -0.02);
      doorGroup.add(doorVoid);
      var doorGlowMat = K.basic(CANDLE, { transparent: true, opacity: 0, depthWrite: false });
      var doorGlow = K.plane(1.42, 2.22, doorGlowMat);
      doorGlow.position.set(0, 0.05, 0.004);
      doorGroup.add(doorGlow);

      var dFrameL = K.box(0.14, 2.34, 0.2, darkWood); dFrameL.position.set(-0.8, 0, 0.04); doorGroup.add(dFrameL);
      var dFrameR = K.box(0.14, 2.34, 0.2, darkWood); dFrameR.position.set(0.8, 0, 0.04); doorGroup.add(dFrameR);
      var dFrameT = K.box(1.8, 0.16, 0.2, darkWood); dFrameT.position.set(0, 2.3, 0.04); doorGroup.add(dFrameT);
      var dSign = K.plane(0.84, 0.3, K.std(0xffffff, {
        map: K.textTex('nt_t2_door_sign', '妆房', {
          w: 192, h: 72, bg: '#1c1110', color: '#e7c66a', fontSize: 44,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      dSign.position.set(0, 2.48, 0.12);
      doorGroup.add(dSign);

      var doorHinge = new T.Group();
      doorHinge.position.set(-0.66, 0, 0.065);
      doorGroup.add(doorHinge);
      var dPanel = K.box(1.32, 2.24, 0.09, K.std(0xe0cbb4, { map: K.texLib.wood(), roughness: 0.82 }));
      dPanel.position.set(0.66, 0.01, 0);
      doorHinge.add(dPanel);
      var dInset = K.box(0.86, 1.35, 0.03, darkWood);
      dInset.position.set(0.66, 0.45, 0.06);
      doorHinge.add(dInset);
      var dBolt = K.box(0.44, 0.08, 0.06, brass);
      dBolt.position.set(1.08, 1.16, 0.1);
      doorHinge.add(dBolt);
      var dHandle = K.sphere(0.05, brass, 10);
      dHandle.position.set(1.16, 1.0, 0.1);
      doorHinge.add(dHandle);
      var dKeyhole = K.box(0.04, 0.09, 0.02, K.std(0x1a100c, { roughness: 0.8 }));
      dKeyhole.position.set(1.08, 0.9, 0.1);
      doorHinge.add(dKeyhole);

      var doorLight = new T.PointLight(CANDLE, 0, 5.5, 1.7);
      doorLight.position.set(5.2, 1.5, -4.55);
      W.add(doorLight);
      ctx.reg('o_t2_door', doorGroup, { anchor: [5.35, 1.25, -4.9], radius: 2.0 });

      /* ---------- 戏服架（东墙中段） ---------- */
      var rack = new T.Group();
      rack.position.set(5.72, 0, 1.5);
      var rackPostA = K.box(0.09, 1.92, 0.09, darkWood); rackPostA.position.set(0, 0, -0.86); rack.add(rackPostA);
      var rackPostB = K.box(0.09, 1.92, 0.09, darkWood); rackPostB.position.set(0, 0, 0.86); rack.add(rackPostB);
      var rackBar = K.cyl(0.035, 0.035, 1.86, darkWood, 8);
      rackBar.rotation.x = Math.PI / 2;
      rackBar.position.set(0, 1.86, 0);
      rack.add(rackBar);
      var rackFoot = K.box(0.5, 0.08, 1.9, darkWood); rackFoot.position.set(0, 0, 0); rack.add(rackFoot);
      var robeColors = [
        { c: 0x8f2420, z: -0.48, h: 1.08 },
        { c: 0x2f5656, z: -0.02, h: 1.16 },
        { c: 0xcfc2ac, z: 0.46, h: 1.0 }
      ];
      for (var ri = 0; ri < robeColors.length; ri++) {
        var rc = robeColors[ri];
        var cloth = K.std(rc.c, { roughness: 0.92, emissive: 0x140b08, emissiveIntensity: 0.3 });
        var rBody = K.cyl(0.075, 0.33, rc.h, cloth, 9);
        rBody.position.set(0.02, 1.82 - rc.h, rc.z);
        rack.add(rBody);
        var rShoulder = K.cyl(0.1, 0.075, 0.16, cloth, 8);
        rShoulder.position.set(0.02, 1.66, rc.z);
        rack.add(rShoulder);
        var rHook = K.box(0.02, 0.16, 0.02, brass);
        rHook.position.set(0.02, 1.8, rc.z);
        rack.add(rHook);
      }
      var rackShadow = K.blobShadow(0.9, 2.1, 0.3);
      rackShadow.position.y = 0.012;
      rack.add(rackShadow);
      W.add(rack);

      /* ---------- 旧戏单木箱（南墙偏西，装饰） ---------- */
      var crate = new T.Group();
      crate.position.set(-3.9, 0, 4.35);
      var cBody = K.box(1.1, 0.56, 0.5, darkWood); crate.add(cBody);
      var cBandL = K.box(0.08, 0.6, 0.54, brass); cBandL.position.set(-0.35, 0, 0); crate.add(cBandL);
      var cBandR = K.box(0.08, 0.6, 0.54, brass); cBandR.position.set(0.35, 0, 0); crate.add(cBandR);
      for (var si = 0; si < 4; si++) {
        var stackSheet = K.box(0.34, 0.07, 0.26, paperMat);
        stackSheet.position.set(-0.2 + si * 0.14, 0.56 + (si % 2) * 0.05, (si % 2 ? 0.04 : -0.03));
        stackSheet.rotation.y = (si - 1.5) * 0.1;
        crate.add(stackSheet);
      }
      var cShadow = K.blobShadow(1.4, 0.8, 0.32); crate.add(cShadow);
      W.add(crate);

      /* ---------- 脸谱挂饰（东墙中段） ---------- */
      var maskGroup = new T.Group();
      maskGroup.position.set(6.34, 1.7, -1.1);
      maskGroup.rotation.y = -Math.PI / 2;
      var maskFrame = K.box(0.68, 0.84, 0.05, darkWood);
      maskFrame.position.set(0, -0.04, -0.02);
      maskGroup.add(maskFrame);
      var maskArt = K.plane(0.58, 0.74, K.std(0xffffff, {
        map: K.texLib.operaMask('blue'), roughness: 0.82, emissive: 0x140c10, emissiveIntensity: 0.42
      }));
      maskArt.position.set(0, 0.01, 0.04);
      maskGroup.add(maskArt);
      W.add(maskGroup);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 70, mode: 'dust', color: 0xd8c6a8, size: 0.032, opacity: 0.2,
        area: { x: 0, z: 0, y: 2.4, w: 11, d: 8, h: 2.5 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var boardTarget = 0, boardCur = 0;
      var hatchTarget = 0, hatchCur = 0;
      var paperTarget = 0, paperCur = 0;
      var doorTarget = 0, doorCur = 0;
      var windTarget = 0, windCur = 0;
      var galleryDone = false;
      var prevPaper = false;

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        var boardDone = !!(fl.t2_board_done || so.p2_1);
        var backDone = !!(fl.t2_backstage_done || so.p2_2);
        galleryDone = !!fl.t6_gallery_done;
        if (backDone && !prevPaper) { try { if (window.ESAudio) window.ESAudio.play('paper'); } catch (e) {} }
        prevPaper = backDone;
        boardTarget = boardDone ? 1 : 0;
        hatchTarget = backDone ? 1 : 0;
        paperTarget = backDone ? 1 : 0;
        doorTarget = backDone ? 1 : 0;
        windTarget = galleryDone ? 1 : 0;
        dBolt.visible = !backDone;
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        // 水牌归位 + 抽屉
        boardCur += (boardTarget - boardCur) * Math.min(1, dt * 3.2);
        for (var pid in plates) {
          if (!Object.prototype.hasOwnProperty.call(plates, pid)) continue;
          var pl = plates[pid];
          pl.group.position.x = pl.startX + (pl.targetX - pl.startX) * boardCur;
          pl.mat.emissiveIntensity = 0.5 + boardCur * (0.85 + Math.sin(t * 3.1 + pl.phase) * 0.08);
        }
        drawerGroup.position.z = 0.42 + 0.46 * boardCur;
        paintGlowMat.opacity = 0.42 * boardCur;
        boardLight.intensity = 0.25 + 0.55 * boardCur;

        // 暗格 + 便笺
        hatchCur += (hatchTarget - hatchCur) * Math.min(1, dt * 4);
        secretPivot.rotation.x = 0.98 * hatchCur;
        secretNote.visible = hatchCur > 0.12;
        hatchLight.intensity = 0.62 * hatchCur;

        // 纸扎检场转头、袖子颤动
        paperCur += (paperTarget - paperCur) * Math.min(1, dt * 2.6);
        headGrp.rotation.y = 0.72 * (1 - paperCur) + Math.sin(t * 7.5) * 0.015 * paperCur;
        headGrp.rotation.z = 0.05 + Math.sin(t * 1.3) * 0.02 * (1 + paperCur);
        headGrp.position.y = 1.17 + Math.sin(t * 1.5) * 0.008;
        armL.rotation.x = 1.12 + Math.sin(t * 1.15 + 0.4) * 0.035 * (1 + paperCur * 2.4) + Math.sin(t * 6.2) * 0.02 * paperCur;
        armR.rotation.x = 1.12 + Math.sin(t * 1.15 + 1.6) * 0.035 * (1 + paperCur * 2.4) - Math.sin(t * 6.2) * 0.02 * paperCur;
        armL.rotation.z = 0.16 + Math.sin(t * 0.95) * 0.03 * (1 + paperCur * 2);
        armR.rotation.z = -0.16 - Math.sin(t * 0.95 + 0.9) * 0.03 * (1 + paperCur * 2);

        // 妆房门
        doorCur += (doorTarget - doorCur) * Math.min(1, dt * 3.6);
        doorHinge.rotation.y = -1.15 * doorCur;
        doorGlowMat.opacity = 0.42 * doorCur;
        doorLight.intensity = 0.85 * doorCur;

        // 大幕风动
        windCur += (windTarget - windCur) * Math.min(1, dt * 1.5);
        var amp = 0.55 + windCur * 0.9;
        curtain.userData.update(dt, t, amp);
        stain.position.x = 0.12 + Math.sin(t * 0.9) * 0.012 * amp;
        stain.rotation.z = Math.sin(t * 0.75) * 0.012 * amp;

        // 灯笼与补光微闪
        if (warmLight) warmLight.intensity = 1.0 + Math.sin(t * 7.2) * 0.06 + Math.sin(t * 13.7) * 0.035;
        roomWarm.intensity = 1.35 + Math.sin(t * 7.2) * 0.07 + Math.sin(t * 13.7) * 0.04;
        coldFill.intensity = 0.42 + Math.sin(t * 0.9) * 0.025;
        northFill.intensity = 0.55 + Math.sin(t * 1.2) * 0.025;
        paperFill.intensity = 0.58 + Math.sin(t * 0.7 + 1.4) * 0.04;
        curtainFill.intensity = 0.5 + Math.sin(t * 1.4 + 0.5) * 0.03;

        dust.userData.update(dt);
      });
    }
  };
})(window);
