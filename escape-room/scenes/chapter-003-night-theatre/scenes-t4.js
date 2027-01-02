/**
 * scenes-t4.js — T3 衣箱库（t4）与吊杆地窖（t4_cellar）程序化场景（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t4 / global.ES_SCENES.t4_cellar
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;
  var MOON = 0x8ea6b2;

  /* =====================================================================
   * SCENE A：t4 衣箱库
   * ===================================================================== */
  SCENES.t4 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 4.0, face: Math.PI },
    lighting: {
      hemiSky: 0x867668, hemiGround: 0x291c15, hemiIntensity: 0.8,
      ambColor: 0x9a8874, ambIntensity: 0.3,
      dirColor: 0x9aa8b8, dirIntensity: 0.4,
      bg: 0x090706, ringColor: GOLD_LIT
    },
    colliders: [
      { x: -5.35, z: -4.85, w: 2.0, d: 0.9 },    // 账桌
      { x: -0.73, z: -4.9, w: 5.35, d: 0.95 },   // 四只衣箱
      { x: 3.55, z: -4.95, w: 1.25, d: 0.55 },   // 吊杆配重架
      { x: -5.62, z: 2.2, w: 0.95, d: 1.75 },    // 旧戏箱
      { x: 5.78, z: 2.4, w: 1.0, d: 1.95 }       // 东南堆箱
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.85;

      var floorMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.92 });
      var wallMat = K.std(0xffffff, { map: K.texLib.wallLattice(), roughness: 0.9 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var lacquer = K.std(0x8c1c16, { roughness: 0.62, metalness: 0.05, emissive: 0x1f0504, emissiveIntensity: 0.25 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var iron = K.std(0x3a3a3c, { metalness: 0.45, roughness: 0.55, emissive: 0x0b0b0d, emissiveIntensity: 0.3 });
      var paperMat = K.std(0xd8c7a2, { roughness: 0.92 });

      /* ---------- 地面 / 墙体 ---------- */
      var floor = K.ground(13, 11, floorMat);
      W.add(floor);
      var runner = K.ground(2.3, 3.8, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      runner.position.set(0.2, 0.014, 1.8);
      W.add(runner);

      var north = K.box(13.3, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, plasterMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, plasterMat); east.position.set(6.5, 0, 0); W.add(east);

      // 南侧矮墙 +「妆房」门洞
      var southL = K.box(5.35, 1.15, 0.24, plasterMat); southL.position.set(-3.825, 0, 5.5); W.add(southL);
      var southR = K.box(5.35, 1.15, 0.24, plasterMat); southR.position.set(3.825, 0, 5.5); W.add(southR);
      var southCapL = K.box(5.35, 0.07, 0.3, darkWood); southCapL.position.set(-3.825, 1.15, 5.5); W.add(southCapL);
      var southCapR = K.box(5.35, 0.07, 0.3, darkWood); southCapR.position.set(3.825, 1.15, 5.5); W.add(southCapR);
      var jambL = K.box(0.18, 2.0, 0.34, darkWood); jambL.position.set(-1.14, 0, 5.36); W.add(jambL);
      var jambR = K.box(0.18, 2.0, 0.34, darkWood); jambR.position.set(1.14, 0, 5.36); W.add(jambR);
      var threshold = K.box(2.2, 0.05, 0.34, darkWood); threshold.position.set(0, 0, 5.36); W.add(threshold);

      var backSignGroup = new T.Group();
      backSignGroup.position.set(1.14, 1.32, 5.54);
      var backBoard = K.box(0.44, 0.98, 0.05, darkWood); backBoard.position.set(0, -0.5, 0); backSignGroup.add(backBoard);
      var backSign = K.plane(0.36, 0.9, K.std(0xffffff, {
        map: K.textTex('nt_t4_backsign', '妆房', {
          w: 128, h: 256, bg: '#1c1110', color: '#e7c66a', fontSize: 54, vertical: true,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      backSign.position.set(0, 0.01, 0.034);
      backSignGroup.add(backSign);
      W.add(backSignGroup);

      // 墙裙
      var skirtN = K.box(13.1, 0.5, 0.12, darkWood); skirtN.position.set(0, 0, -5.38); W.add(skirtN);
      var skirtW = K.box(0.12, 0.5, 11.0, darkWood); skirtW.position.set(-6.38, 0, 0); W.add(skirtW);
      var skirtE = K.box(0.12, 0.5, 11.0, darkWood); skirtE.position.set(6.38, 0, 0); W.add(skirtE);
      var skirtSL = K.box(5.2, 0.45, 0.1, darkWood); skirtSL.position.set(-3.825, 0, 5.39); W.add(skirtSL);
      var skirtSR = K.box(5.2, 0.45, 0.1, darkWood); skirtSR.position.set(3.825, 0, 5.39); W.add(skirtSR);

      // 顶梁
      var beam1 = K.box(13.0, 0.14, 0.18, darkWood); beam1.position.set(0, 2.56, -2.6); W.add(beam1);
      var beam2 = K.box(13.0, 0.14, 0.18, darkWood); beam2.position.set(0, 2.56, 0.2); W.add(beam2);

      /* ---------- 衣箱账簿账桌（北墙西端） ---------- */
      var ledgerGroup = new T.Group();
      ledgerGroup.position.set(-5.35, 0, -4.85);
      W.add(ledgerGroup);
      var ldBody = K.box(1.75, 0.78, 0.62, darkWood); ledgerGroup.add(ldBody);
      var ldTop = K.box(1.9, 0.07, 0.76, redWood); ldTop.position.set(0, 0.78, 0.02); ledgerGroup.add(ldTop);
      var ldEdge = K.box(1.92, 0.03, 0.05, brass); ldEdge.position.set(0, 0.76, 0.4); ledgerGroup.add(ldEdge);
      var ldPanel = K.box(0.72, 0.42, 0.04, K.std(0xc9b096, { map: K.texLib.wood(), roughness: 0.82 }));
      ldPanel.position.set(-0.38, 0.16, 0.32); ledgerGroup.add(ldPanel);
      var ldKnob = K.sphere(0.04, brass, 8); ldKnob.position.set(-0.38, 0.37, 0.36); ledgerGroup.add(ldKnob);
      var ldPanel2 = K.box(0.72, 0.42, 0.04, K.std(0xc9b096, { map: K.texLib.wood(), roughness: 0.82 }));
      ldPanel2.position.set(0.42, 0.16, 0.32); ledgerGroup.add(ldPanel2);
      // 摊开的账簿
      var ledgerTexL = K.tex('nt_t4_ledgerL', 192, 224, function (c, w, h) {
        c.fillStyle = '#d9caa8'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 40; i++) {
          c.fillStyle = 'rgba(110,82,48,' + Math.random() * 0.12 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 1 + Math.random() * 3);
        }
        c.strokeStyle = '#7a1a14'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#5a1812'; c.font = '700 26px "KaiTi","STKaiti",serif';
        c.textAlign = 'center'; c.fillText('衣箱账簿', w / 2, 44);
        c.fillStyle = '#2e1c12'; c.font = '700 22px "KaiTi","STKaiti",serif';
        c.fillText('先大衣箱', w / 2, 88); c.fillText('（蟒袍）', w / 2, 118);
        c.fillText('次二衣箱', w / 2, 152); c.fillText('（靠甲）', w / 2, 182);
      });
      var ledgerTexR = K.tex('nt_t4_ledgerR', 192, 224, function (c, w, h) {
        c.fillStyle = '#d9caa8'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 40; i++) {
          c.fillStyle = 'rgba(110,82,48,' + Math.random() * 0.12 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 1 + Math.random() * 3);
        }
        c.strokeStyle = '#7a1a14'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#2e1c12'; c.font = '700 22px "KaiTi","STKaiti",serif';
        c.textAlign = 'center';
        c.fillText('再三层箱', w / 2, 58); c.fillText('（褶子）', w / 2, 88);
        c.fillText('末盔头箱', w / 2, 128); c.fillText('（冠帽）', w / 2, 158);
        c.fillStyle = '#8a1a14'; c.font = '700 18px "KaiTi","STKaiti",serif';
        c.fillText('—— 班主 记', w / 2, 198);
      });
      var ledgerCover = K.box(0.78, 0.03, 0.46, K.std(0x2c1c14, { roughness: 0.86 }));
      ledgerCover.position.set(0, 0.85, 0.05); ledgerGroup.add(ledgerCover);
      var pageL = K.ground(0.31, 0.38, K.std(0xffffff, { map: ledgerTexL, roughness: 0.9, emissive: 0x1d160d, emissiveIntensity: 0.35 }));
      pageL.position.set(-0.2, 0.888, 0.05); pageL.rotation.y = 0.07; ledgerGroup.add(pageL);
      var pageR = K.ground(0.31, 0.38, K.std(0xffffff, { map: ledgerTexR, roughness: 0.9, emissive: 0x1d160d, emissiveIntensity: 0.35 }));
      pageR.position.set(0.2, 0.888, 0.05); pageR.rotation.y = -0.07; ledgerGroup.add(pageR);
      var ledgerSpine = K.box(0.03, 0.012, 0.4, K.std(0x5a1a14, { roughness: 0.8 }));
      ledgerSpine.position.set(0, 0.885, 0.05); ledgerGroup.add(ledgerSpine);
      var inkStone = K.box(0.16, 0.035, 0.12, K.std(0x18181a, { roughness: 0.4, metalness: 0.2 }));
      inkStone.position.set(0.58, 0.86, 0.18); ledgerGroup.add(inkStone);
      var brush = K.cyl(0.012, 0.012, 0.3, darkWood, 6);
      brush.rotation.z = Math.PI / 2; brush.rotation.y = 0.35;
      brush.position.set(0.42, 0.89, 0.22); ledgerGroup.add(brush);
      ctx.reg('o_t4_ledger', ledgerGroup, { anchor: [-5.35, 1.05, -4.5], radius: 2.1 });

      /* ---------- 四只大衣箱（北墙中段） ---------- */
      var chestsGroup = new T.Group();
      W.add(chestsGroup);
      var chestDefs = [
        { id: 'big', label: '大衣箱', x: -2.95, w: 1.28, h: 0.76, d: 0.78 },
        { id: 'second', label: '二衣箱', x: -1.46, w: 1.24, h: 0.73, d: 0.76 },
        { id: 'third', label: '三层箱', x: 0.01, w: 1.24, h: 0.7, d: 0.76 },
        { id: 'helmet', label: '盔头箱', x: 1.48, w: 1.2, h: 0.66, d: 0.74 }
      ];
      var chests = [];
      for (var ci = 0; ci < chestDefs.length; ci++) {
        var cd = chestDefs[ci];
        var cg = new T.Group();
        cg.position.set(cd.x, 0, -4.9);
        chestsGroup.add(cg);
        var body = K.box(cd.w, cd.h, cd.d, redWood); cg.add(body);
        var bodyTrim = K.box(cd.w + 0.03, 0.07, cd.d + 0.03, darkWood);
        bodyTrim.position.y = 0.02; cg.add(bodyTrim);
        var bandL = K.box(0.07, cd.h + 0.02, cd.d + 0.035, brass);
        bandL.position.set(-cd.w * 0.3, 0, 0); cg.add(bandL);
        var bandR = K.box(0.07, cd.h + 0.02, cd.d + 0.035, brass);
        bandR.position.set(cd.w * 0.3, 0, 0); cg.add(bandR);
        var latch = K.box(0.12, 0.14, 0.04, brass);
        latch.position.set(0, cd.h - 0.16, cd.d / 2 + 0.02); cg.add(latch);
        var plate = K.plane(0.78, 0.25, K.std(0xffffff, {
          map: K.textTex('nt_t4_chest_' + cd.id, cd.label, {
            w: 256, h: 84, bg: '#1c1110', color: '#f0cf7a', fontSize: 48,
            border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
          }),
          roughness: 0.84, emissive: 0x241708, emissiveIntensity: 0.4
        }));
        plate.position.set(0, 0.28, cd.d / 2 + 0.045);
        cg.add(plate);
        // 箱内黑暗开口与叠放戏衣
        var cavity = K.box(cd.w - 0.16, 0.02, cd.d - 0.16, K.std(0x150e0a, { roughness: 0.96 }));
        cavity.position.set(0, cd.h + 0.002, 0); cg.add(cavity);
        var folded = K.box(cd.w - 0.34, 0.06, cd.d - 0.34, K.std(ci === 0 ? 0xe2d8c0 : (ci === 1 ? 0x8c1c18 : (ci === 2 ? 0x2f5d7a : 0xc9a24a)), {
          roughness: 0.9, map: K.texLib.curtainVelvet(), emissive: 0x1a120c, emissiveIntensity: 0.3
        }));
        folded.position.set(0, cd.h + 0.02, 0);
        folded.visible = false;
        cg.add(folded);

        var lidPivot = new T.Group();
        lidPivot.position.set(0, cd.h, -cd.d / 2);
        cg.add(lidPivot);
        var lid = K.box(cd.w + 0.04, 0.12, cd.d + 0.04, lacquer);
        lid.position.set(0, 0, cd.d / 2); lidPivot.add(lid);
        var lidBandL = K.box(0.07, 0.03, cd.d + 0.07, brass);
        lidBandL.position.set(-cd.w * 0.3, 0.12, cd.d / 2); lidPivot.add(lidBandL);
        var lidBandR = K.box(0.07, 0.03, cd.d + 0.07, brass);
        lidBandR.position.set(cd.w * 0.3, 0.12, cd.d / 2); lidPivot.add(lidBandR);
        var lidShadow = K.blobShadow(cd.w * 1.3, cd.d * 1.5, 0.28);
        lidShadow.position.set(0, 0.015, cd.d * 0.18);
        cg.add(lidShadow);

        chests.push({ lidPivot: lidPivot, folded: folded, h: cd.h });
      }
      // 百蝶戏衣（解谜后从大衣箱升起）
      var xiyiGroup = new T.Group();
      xiyiGroup.position.set(-2.95, 0.85, -4.84);
      xiyiGroup.visible = false;
      W.add(xiyiGroup);
      var xiyiSilk = K.std(0xeee6d2, { roughness: 0.82, emissive: 0x3a3426, emissiveIntensity: 0.45 });
      var xiyiBlue = K.std(0x2f6f8a, { roughness: 0.7, emissive: 0x0c2a36, emissiveIntensity: 0.45 });
      var xiyiRed = K.std(0xa8241b, { roughness: 0.7, emissive: 0x300806, emissiveIntensity: 0.5 });
      var xiyiGold = K.std(GOLD_LIT, { metalness: 0.4, roughness: 0.5, emissive: 0x3a2a0a, emissiveIntensity: 0.45 });
      var xyBody = K.box(0.56, 0.86, 0.08, xiyiSilk); xyBody.position.set(0, 0.47, 0); xiyiGroup.add(xyBody);
      var xySleeveL = K.box(0.42, 0.17, 0.1, xiyiSilk); xySleeveL.position.set(-0.44, 0.72, 0); xiyiGroup.add(xySleeveL);
      var xySleeveR = K.box(0.42, 0.17, 0.1, xiyiSilk); xySleeveR.position.set(0.44, 0.72, 0); xiyiGroup.add(xySleeveR);
      var xyCuffL = K.box(0.07, 0.19, 0.12, xiyiBlue); xyCuffL.position.set(-0.64, 0.72, 0); xiyiGroup.add(xyCuffL);
      var xyCuffR = K.box(0.07, 0.19, 0.12, xiyiBlue); xyCuffR.position.set(0.64, 0.72, 0); xiyiGroup.add(xyCuffR);
      var xyCollarL = K.box(0.06, 0.32, 0.03, xiyiBlue);
      xyCollarL.position.set(-0.08, 0.76, 0.06); xyCollarL.rotation.z = 0.34; xiyiGroup.add(xyCollarL);
      var xyCollarR = K.box(0.06, 0.32, 0.03, xiyiBlue);
      xyCollarR.position.set(0.08, 0.76, 0.06); xyCollarR.rotation.z = -0.34; xiyiGroup.add(xyCollarR);
      var xySash = K.box(0.6, 0.09, 0.11, xiyiRed); xySash.position.set(0, 0.42, 0); xiyiGroup.add(xySash);
      var xyPendant = K.box(0.07, 0.2, 0.06, xiyiRed); xyPendant.position.set(0, 0.28, 0.08); xiyiGroup.add(xyPendant);
      var xyHem = K.box(0.58, 0.07, 0.11, xiyiBlue); xyHem.position.set(0, 0.07, 0); xiyiGroup.add(xyHem);
      var bflyPts = [
        [-0.16, 0.62], [0.14, 0.58], [-0.08, 0.5], [0.18, 0.44], [-0.18, 0.34],
        [0.08, 0.3], [-0.12, 0.2], [0.16, 0.16], [-0.02, 0.66], [0.02, 0.12]
      ];
      for (var bfi = 0; bfi < bflyPts.length; bfi++) {
        var bfly = K.box(0.075, 0.05, 0.03, bfi % 3 === 0 ? xiyiRed : (bfi % 3 === 1 ? xiyiBlue : xiyiGold));
        bfly.position.set(bflyPts[bfi][0], bflyPts[bfi][1], 0.06);
        bfly.rotation.z = (bfi % 2 ? 1 : -1) * 0.5;
        xiyiGroup.add(bfly);
      }
      var xiyiGlowMat = K.basic(0xffd68a, { transparent: true, opacity: 0, depthWrite: false });
      var xyGlow = new T.Mesh(new T.PlaneGeometry(1.3, 1.0), xiyiGlowMat);
      xyGlow.rotation.x = -Math.PI / 2;
      xyGlow.position.set(0, 0.04, 0);
      xiyiGroup.add(xyGlow);
      var xiyiLight = new T.PointLight(CANDLE, 0, 4.5, 1.8);
      xiyiLight.position.set(-2.95, 1.8, -4.35);
      W.add(xiyiLight);
      ctx.reg('o_t4_chests', chestsGroup, { anchor: [-0.73, 1.1, -4.4], radius: 2.7 });

      /* ---------- 吊杆配重（北墙偏东） ---------- */
      var rackGroup = new T.Group();
      rackGroup.position.set(3.55, 0, -4.95);
      W.add(rackGroup);
      var rackBack = K.box(1.04, 2.0, 0.07, darkWood); rackBack.position.set(0, 0.3, -0.04); rackGroup.add(rackBack);
      var rackPostL = K.box(0.1, 2.44, 0.14, redWood); rackPostL.position.set(-0.54, 0.12, 0.04); rackGroup.add(rackPostL);
      var rackPostR = K.box(0.1, 2.44, 0.14, redWood); rackPostR.position.set(0.54, 0.12, 0.04); rackGroup.add(rackPostR);
      var rackTop = K.box(1.18, 0.12, 0.16, redWood); rackTop.position.set(0, 2.44, 0.05); rackGroup.add(rackTop);
      var rackPlaque = K.plane(0.7, 0.24, K.std(0xffffff, {
        map: K.textTex('nt_t4_rackname', '吊杆配重', {
          w: 256, h: 80, bg: '#1c1110', color: '#e7c66a', fontSize: 42,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.84, emissive: 0x201408, emissiveIntensity: 0.4
      }));
      rackPlaque.position.set(0, 2.12, 0.12);
      rackGroup.add(rackPlaque);

      var glowTex = K.tex('nt_t4_bulbglow', 128, 128, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,224,168,0.95)');
        g.addColorStop(0.35, 'rgba(255,190,110,0.45)');
        g.addColorStop(1, 'rgba(255,170,90,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
      var rigLampX = [-0.36, -0.12, 0.12, 0.36];
      var rigLamps = [];
      var weights = [];
      for (var rgi = 0; rgi < 4; rgi++) {
        var lx = rigLampX[rgi];
        var rbMat = K.std(0xffe2ba, { roughness: 0.4, emissive: CANDLE, emissiveIntensity: 0.12 });
        var rBulb = K.sphere(0.07, rbMat, 10);
        rBulb.position.set(lx, 1.94, 0.16);
        rackGroup.add(rBulb);
        var rGlowMat = K.basic(0xffd08a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
        var rGlow = new T.Mesh(new T.PlaneGeometry(0.36, 0.36), rGlowMat);
        rGlow.position.set(lx, 1.94, 0.2);
        rackGroup.add(rGlow);
        rigLamps.push({ mat: rbMat, glowMat: rGlowMat, glow: rGlow, lit: false });

        // 铁索与配重块
        var rope = K.cyl(0.013, 0.013, 1.05, iron, 6);
        rope.position.set(lx, 1.02, 0.06);
        rackGroup.add(rope);
        var weight = new T.Group();
        weight.position.set(lx, 0.52, 0.06);
        rackGroup.add(weight);
        var wBlock = K.box(0.17, 0.34, 0.15, K.std(0x55504a, { roughness: 0.6, metalness: 0.35 }));
        weight.add(wBlock);
        var wBand = K.box(0.19, 0.04, 0.17, brass);
        wBand.position.y = 0.2; weight.add(wBand);
        var wBand2 = K.box(0.19, 0.04, 0.17, brass);
        wBand2.position.y = 0.03; weight.add(wBand2);
        weights.push(weight);
      }
      // 头顶垂下的吊杆
      var dropBatten = new T.Group();
      dropBatten.position.set(0, 2.38, -1.2);
      W.add(dropBatten);
      var battenBar = K.box(7.4, 0.11, 0.13, darkWood); dropBatten.add(battenBar);
      var battenTrimL = K.box(0.16, 0.15, 0.17, brass); battenTrimL.position.set(-3.68, -0.02, 0); dropBatten.add(battenTrimL);
      var battenTrimR = K.box(0.16, 0.15, 0.17, brass); battenTrimR.position.set(3.68, -0.02, 0); dropBatten.add(battenTrimR);
      for (var dri = 0; dri < 6; dri++) {
        var dr = K.cyl(0.014, 0.014, 0.5, K.std(0x6a5a48, { roughness: 0.9 }), 6);
        dr.position.set(-3.0 + dri * 1.2, 0.07, 0);
        dropBatten.add(dr);
        var dhook = K.box(0.05, 0.1, 0.05, iron);
        dhook.position.set(-3.0 + dri * 1.2, -0.1, 0);
        dropBatten.add(dhook);
      }
      var riggingLight = new T.PointLight(CANDLE, 0.4, 5.6, 1.8);
      riggingLight.position.set(3.55, 1.75, -4.25);
      W.add(riggingLight);
      ctx.reg('o_t4_rigging', rackGroup, { anchor: [3.35, 1.1, -4.5], radius: 2.4 });

      /* ---------- 乐池门（北墙东端） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(5.35, 0, -5.34);
      W.add(doorGroup);
      var doorVoidMat = K.std(0x1a0f09, { roughness: 0.95, emissive: 0x3a2410, emissiveIntensity: 0.32 });
      var doorVoid = K.plane(1.5, 2.3, doorVoidMat);
      doorVoid.position.set(0, 0.02, -0.04);
      doorGroup.add(doorVoid);
      var dFrameL = K.box(0.14, 2.36, 0.18, darkWood); dFrameL.position.set(-0.82, 0, 0.04); doorGroup.add(dFrameL);
      var dFrameR = K.box(0.14, 2.36, 0.18, darkWood); dFrameR.position.set(0.82, 0, 0.04); doorGroup.add(dFrameR);
      var dFrameT = K.box(1.78, 0.16, 0.18, darkWood); dFrameT.position.set(0, 2.34, 0.04); doorGroup.add(dFrameT);
      var doorPlaque = K.plane(0.96, 0.28, K.std(0xffffff, {
        map: K.textTex('nt_t4_doorname', '乐池', {
          w: 256, h: 72, bg: '#1c1110', color: '#e7c66a', fontSize: 44,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.84, emissive: 0x201408, emissiveIntensity: 0.4
      }));
      doorPlaque.position.set(0, 2.46, 0.14);
      doorGroup.add(doorPlaque);
      var doorHinge = new T.Group();
      doorHinge.position.set(-0.68, 0, 0.075);
      doorGroup.add(doorHinge);
      var doorPanel = K.box(1.36, 2.28, 0.09, K.std(0xe0cbb4, { map: K.texLib.wood(), roughness: 0.82 }));
      doorPanel.position.set(0.68, 0.01, 0);
      doorHinge.add(doorPanel);
      var doorInset = K.box(0.92, 1.42, 0.03, darkWood);
      doorInset.position.set(0.68, 0.44, 0.06);
      doorHinge.add(doorInset);
      var doorLock = K.box(0.18, 0.24, 0.08, brass);
      doorLock.position.set(1.12, 1.0, 0.09);
      doorHinge.add(doorLock);
      var doorKeyhole = K.box(0.045, 0.09, 0.02, K.std(0x1a100c, { roughness: 0.8 }));
      doorKeyhole.position.set(1.12, 1.07, 0.14);
      doorHinge.add(doorKeyhole);
      var doorGlowMat = K.basic(0xffc27a, { transparent: true, opacity: 0, depthWrite: false });
      var doorGlow = K.plane(1.4, 2.0, doorGlowMat);
      doorGlow.position.set(0, 0.08, 0.0);
      doorGroup.add(doorGlow);
      var doorLight = new T.PointLight(CANDLE, 0, 5.5, 1.7);
      doorLight.position.set(5.2, 1.5, -4.55);
      W.add(doorLight);
      ctx.reg('o_t4_door', doorGroup, { anchor: [5.35, 1.25, -4.75], radius: 2.0 });

      /* ---------- 吊杆地窖口（配重灯解谜后露出） ---------- */
      var hatchGroup = new T.Group();
      hatchGroup.position.set(4.25, 0, -0.96);
      W.add(hatchGroup);
      var hatchPit = K.ground(1.12, 1.12, K.std(0x05070a, { roughness: 0.96, emissive: 0x0a1418, emissiveIntensity: 0.45 }));
      hatchPit.position.set(0, 0.025, 0);
      hatchGroup.add(hatchPit);
      var hatchGlowMat = K.basic(0x4d8a9a, { transparent: true, opacity: 0.16, depthWrite: false });
      var hatchGlow = K.ground(0.84, 0.84, hatchGlowMat);
      hatchGlow.position.set(0, 0.032, 0);
      hatchGroup.add(hatchGlow);
      var hatchRailN = K.box(1.26, 0.08, 0.1, iron); hatchRailN.position.set(0, 0.01, -0.56); hatchGroup.add(hatchRailN);
      var hatchRailS = K.box(1.26, 0.08, 0.1, iron); hatchRailS.position.set(0, 0.01, 0.52); hatchGroup.add(hatchRailS);
      var hatchRailW = K.box(0.1, 0.08, 1.08, iron); hatchRailW.position.set(-0.58, 0.01, -0.02); hatchGroup.add(hatchRailW);
      var hatchRailE = K.box(0.1, 0.08, 1.08, iron); hatchRailE.position.set(0.58, 0.01, -0.02); hatchGroup.add(hatchRailE);
      for (var hr = 0; hr < 3; hr++) {
        var rung = K.box(0.74, 0.035, 0.05, K.std(0x5a5048, { roughness: 0.6, metalness: 0.35 }));
        rung.position.set(0, 0.02, -0.36 + hr * 0.26);
        hatchGroup.add(rung);
      }
      var hatchLadderL = K.box(0.05, 0.02, 0.85, iron); hatchLadderL.position.set(-0.36, 0.045, 0); hatchGroup.add(hatchLadderL);
      var hatchLadderR = K.box(0.05, 0.02, 0.85, iron); hatchLadderR.position.set(0.36, 0.045, 0); hatchGroup.add(hatchLadderR);
      ctx.reg('o_t4_cellar', hatchGroup, { anchor: [4.25, 0.5, -0.96], radius: 1.8 });

      // 可掀开的木板盖（未解配重灯时合着）
      var coverPivot = new T.Group();
      coverPivot.position.set(4.25, 0.06, -1.54);
      W.add(coverPivot);
      var coverPanel = K.box(1.24, 0.07, 1.18, darkWood);
      coverPanel.position.set(0, 0, 0.59);
      coverPivot.add(coverPanel);
      var coverIron = K.box(1.26, 0.02, 0.1, iron);
      coverIron.position.set(0, 0.075, 0.59);
      coverPivot.add(coverIron);
      var coverRing = K.box(0.18, 0.04, 0.05, brass);
      coverRing.position.set(0, 0.08, 1.08);
      coverPivot.add(coverRing);

      /* ---------- 旧戏箱（西墙南段） ---------- */
      var oldboxGroup = new T.Group();
      oldboxGroup.position.set(-5.62, 0, 2.2);
      oldboxGroup.rotation.y = Math.PI / 2;
      W.add(oldboxGroup);
      var obBody = K.box(1.46, 0.78, 0.72, K.std(0xa08a70, { map: K.texLib.wood(), roughness: 0.9 }));
      oldboxGroup.add(obBody);
      var obLid = K.box(1.5, 0.12, 0.76, K.std(0xb09678, { map: K.texLib.wood(), roughness: 0.88 }));
      obLid.position.set(0, 0.78, -0.02);
      oldboxGroup.add(obLid);
      var obBand1 = K.box(0.08, 0.92, 0.78, K.std(0x4a4038, { roughness: 0.7, metalness: 0.3 }));
      obBand1.position.set(-0.46, 0, 0); oldboxGroup.add(obBand1);
      var obBand2 = K.box(0.08, 0.92, 0.78, K.std(0x4a4038, { roughness: 0.7, metalness: 0.3 }));
      obBand2.position.set(0.46, 0, 0); oldboxGroup.add(obBand2);
      // 交叉封条
      var sealA = K.box(1.5, 0.02, 0.13, paperMat); sealA.position.set(0, 0.905, 0.02); sealA.rotation.y = 0.12; oldboxGroup.add(sealA);
      var sealB = K.box(1.5, 0.02, 0.13, paperMat); sealB.position.set(0, 0.91, 0.02); sealB.rotation.y = -0.12; oldboxGroup.add(sealB);
      // 朱砂「沈」
      var shen = K.plane(0.36, 0.36, K.std(0xffffff, {
        map: K.textTex('nt_t4_shen', '沈', {
          w: 128, h: 128, bg: '#d8c7a2', color: '#9c1a14', fontSize: 96,
          border: '#6a4a2a', borderWidth: 5, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.9, emissive: 0x2a0a06, emissiveIntensity: 0.35
      }));
      shen.rotation.x = -Math.PI / 2;
      shen.rotation.z = Math.PI;
      shen.position.set(0.12, 0.922, -0.1);
      oldboxGroup.add(shen);
      var obShadow = K.blobShadow(1.8, 1.15, 0.32); oldboxGroup.add(obShadow);
      ctx.reg('o_t4_oldbox', oldboxGroup, { anchor: [-5.15, 1.05, 2.2], radius: 2.0 });

      /* ---------- 东南角堆箱（装饰） ---------- */
      var stack = new T.Group();
      stack.position.set(5.78, 0, 2.4);
      W.add(stack);
      var st1 = K.box(0.9, 0.68, 1.7, K.std(0x8c6a50, { map: K.texLib.wood(), roughness: 0.9 })); stack.add(st1);
      var st2 = K.box(0.82, 0.52, 1.35, K.std(0xa08a70, { map: K.texLib.wood(), roughness: 0.9 }));
      st2.position.set(-0.02, 0.68, -0.1); st2.rotation.y = 0.08; stack.add(st2);
      var stBand = K.box(0.94, 0.05, 1.74, brass); stBand.position.set(0, 0.58, 0); stack.add(stBand);
      var stBand2 = K.box(0.06, 0.7, 1.74, brass); stBand2.position.set(-0.34, 0, 0); stack.add(stBand2);
      var stShadow = K.blobShadow(1.25, 2.1, 0.3); stack.add(stShadow);

      /* ---------- 灯光 ---------- */
      var roomWarm = new T.PointLight(0xffb463, 1.1, 12, 1.7);
      roomWarm.position.set(-0.2, 2.15, 0.8);
      W.add(roomWarm);
      var coldFill = new T.PointLight(0x6f8aa2, 0.52, 11, 1.7);
      coldFill.position.set(4.4, 2.1, 1.4);
      W.add(coldFill);
      var westFill = new T.PointLight(0xffc890, 0.42, 8, 1.7);
      westFill.position.set(-4.2, 2.0, 0.4);
      W.add(westFill);
      var chestFill = new T.PointLight(0xffc27a, 0.42, 8.5, 1.7);
      chestFill.position.set(-0.9, 2.05, -3.3);
      W.add(chestFill);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 74, mode: 'dust', color: 0xd8c6a8, size: 0.032, opacity: 0.2,
        area: { x: 0, z: 0, y: 2.4, w: 11, d: 8, h: 2.5 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var wardrobeDone = false, riggingDone = false, cellarDone = false, exitReady = false;
      var chestT = 0, xiyiCur = 0, riggingCur = 0, coverCur = 0, doorCur = 0;
      var RIG_INIT = [true, false, false, true];

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        wardrobeDone = !!(fl.t4_wardrobe_open || so.p4_1);
        riggingDone = !!(fl.t4_rigging_done || so.p4_2);
        cellarDone = !!(fl.t4_cellar_done || so.p4_3);
        exitReady = wardrobeDone && cellarDone;
        doorLock.visible = !exitReady;
        var lit = riggingDone ? [true, true, true, true] : RIG_INIT;
        for (var i = 0; i < rigLamps.length; i++) rigLamps[i].lit = !!lit[i];
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        // 四只衣箱依次弹开
        if (wardrobeDone) chestT += dt; else chestT = 0;
        for (var i = 0; i < chests.length; i++) {
          var op = Math.max(0, Math.min(1, (chestT - i * 0.26) * 2.6));
          var eased = op * op * (3 - 2 * op);
          chests[i].lidPivot.rotation.x = -1.22 * eased;
          chests[i].folded.visible = op > 0.35;
        }

        // 百蝶戏衣从大衣箱升起
        xiyiCur += ((wardrobeDone ? 1 : 0) - xiyiCur) * Math.min(1, dt * 2.4);
        xiyiGroup.visible = xiyiCur > 0.025;
        xiyiGroup.position.y = 0.85 + 0.62 * xiyiCur + Math.sin(t * 1.5) * 0.03 * xiyiCur;
        xiyiGroup.rotation.y = 0.16 * xiyiCur + Math.sin(t * 0.7) * 0.05 * xiyiCur;
        xiyiGroup.scale.setScalar(0.3 + 0.7 * xiyiCur);
        xiyiGlowMat.opacity = 0.36 * xiyiCur;
        xiyiLight.intensity = 0.9 * xiyiCur + Math.sin(t * 5.2) * 0.04 * xiyiCur;

        // 吊杆配重
        riggingCur += ((riggingDone ? 1 : 0) - riggingCur) * Math.min(1, dt * 2.2);
        var rlit = 0;
        for (var li = 0; li < rigLamps.length; li++) {
          var rl = rigLamps[li];
          var on = !!rl.lit;
          if (on) rlit++;
          var flk = on ? (0.92 + Math.sin(t * 7.2 + li * 1.9) * 0.06 + Math.sin(t * 12.4 + li) * 0.03) : 0;
          rl.mat.emissiveIntensity = on ? 1.3 * flk : 0.1;
          rl.glowMat.opacity = on ? 0.5 * flk : 0;
          rl.glow.visible = on;
        }
        riggingLight.intensity = 0.38 + rlit * 0.16 + Math.sin(t * 6.8) * 0.025;
        for (var wi = 0; wi < weights.length; wi++) {
          weights[wi].position.y = 0.52 - 0.24 * riggingCur + (riggingDone ? Math.sin(t * 1.4 + wi) * 0.004 : 0);
        }
        dropBatten.position.y = 2.38 - 0.62 * riggingCur + Math.sin(t * 1.25) * 0.015 * riggingCur;
        dropBatten.rotation.z = Math.sin(t * 0.85) * 0.014 * riggingCur;

        // 地窖盖板
        coverCur += ((riggingDone ? 1 : 0) - coverCur) * Math.min(1, dt * 3.2);
        coverPivot.rotation.x = -1.16 * coverCur;
        hatchGlowMat.opacity = 0.14 + Math.sin(t * 2.0) * 0.045;

        // 乐池门
        doorCur += ((exitReady ? 1 : 0) - doorCur) * Math.min(1, dt * 3.4);
        doorHinge.rotation.y = -1.15 * doorCur;
        doorGlowMat.opacity = 0.34 * doorCur;
        doorLight.intensity = 0.78 * doorCur;

        roomWarm.intensity = 1.1 + Math.sin(t * 6.8) * 0.05 + Math.sin(t * 12.6) * 0.03;
        coldFill.intensity = 0.52 + Math.sin(t * 0.9) * 0.025;
        westFill.intensity = 0.42 + Math.sin(t * 1.1 + 0.4) * 0.02;
        chestFill.intensity = 0.42 + Math.sin(t * 1.0 + 0.5) * 0.025 + xiyiCur * 0.12;

        dust.userData.update(dt);
      });
    }
  };

  /* =====================================================================
   * SCENE B：t4_cellar 吊杆地窖（单线分支）
   * ===================================================================== */
  SCENES.t4_cellar = {
    bounds: { minX: -5, maxX: 5, minZ: -4, maxZ: 4 },
    spawn: { x: 0, z: 1.6, face: Math.PI },
    lighting: {
      hemiSky: 0x8c9cac, hemiGround: 0x30251c, hemiIntensity: 1.25,
      ambColor: 0x8090a0, ambIntensity: 0.46,
      dirColor: 0x9eb6c4, dirIntensity: 0.5,
      bg: 0x080707, ringColor: GOLD_LIT
    },
    colliders: [
      { x: -2.7, z: -2.85, w: 1.32, d: 1.2 },     // 北西旧戏箱堆（马灯旁）
      { x: 1.5, z: -2.95, w: 1.45, d: 0.85 },     // 撬开的旧戏箱
      { x: -0.4, z: -3.3, w: 1.1, d: 0.66 },      // 北中木箱
      { x: 3.5, z: -2.9, w: 1.15, d: 0.8 },       // 东北木箱
      { x: -4.45, z: 0.1, w: 0.7, d: 1.6 }        // 西墙木桶
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.45;

      var floorMat = K.std(0xc8c0b2, { map: K.texLib.floorStone(), roughness: 0.96 });
      var wallMat = K.std(0xc4baaa, { map: K.texLib.wallPlaster(), roughness: 0.96 });
      var darkWood = K.std(0xe0ccb0, { map: K.texLib.wood(), roughness: 0.9 });
      var oldWood = K.std(0xd4bea0, { map: K.texLib.wood(), roughness: 0.92 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.82 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var iron = K.std(0x3a3a3c, { metalness: 0.45, roughness: 0.55, emissive: 0x0b0b0d, emissiveIntensity: 0.3 });
      var paperMat = K.std(0xd8c7a2, { roughness: 0.92 });

      /* ---------- 地面 / 墙体 ---------- */
      var floor = K.ground(10, 8, floorMat);
      W.add(floor);
      var north = K.box(10.3, WALL_H, 0.24, wallMat); north.position.set(0, 0, -4); W.add(north);
      var west = K.box(0.24, WALL_H, 8.2, wallMat); west.position.set(-5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 8.2, wallMat); east.position.set(5, 0, 0); W.add(east);

      // 南侧矮墙 + 上行阶梯门洞
      var southL = K.box(4.35, 1.05, 0.24, wallMat); southL.position.set(-2.825, 0, 4); W.add(southL);
      var southR = K.box(4.35, 1.05, 0.24, wallMat); southR.position.set(2.825, 0, 4); W.add(southR);
      var southCapL = K.box(4.35, 0.07, 0.3, darkWood); southCapL.position.set(-2.825, 1.05, 4); W.add(southCapL);
      var southCapR = K.box(4.35, 0.07, 0.3, darkWood); southCapR.position.set(2.825, 1.05, 4); W.add(southCapR);
      var jambL = K.box(0.18, 1.8, 0.34, darkWood); jambL.position.set(-0.76, 0, 3.94); W.add(jambL);
      var jambR = K.box(0.18, 1.8, 0.34, darkWood); jambR.position.set(0.76, 0, 3.94); W.add(jambR);
      var threshold = K.box(1.5, 0.05, 0.34, darkWood); threshold.position.set(0, 0, 3.94); W.add(threshold);
      // 门洞外漏下的月光（柔和渐变，避免出现硬边方块）
      var moonTex = K.tex('nt_t4sp_moon', 64, 128, function (c, w, h) {
        c.clearRect(0, 0, w, h);
        var g = c.createRadialGradient(w / 2, h * 0.5, 2, w / 2, h * 0.5, w * 0.5);
        g.addColorStop(0, 'rgba(158,200,222,0.75)');
        g.addColorStop(0.55, 'rgba(112,158,186,0.26)');
        g.addColorStop(1, 'rgba(80,120,150,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
      var moonGlowMat = K.basic(0xffffff, { map: moonTex, transparent: true, opacity: 0.46, depthWrite: false });
      var moonGlow = K.plane(1.8, 1.8, moonGlowMat);
      moonGlow.position.set(0, 0.88, 4.28);
      W.add(moonGlow);
      var exitSign = K.plane(0.68, 0.24, K.std(0xffffff, {
        map: K.textTex('nt_t4sp_exitsign', '衣箱库', {
          w: 192, h: 64, bg: '#1c1110', color: '#e7c66a', fontSize: 38,
          border: '#8a6a2a', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.85, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      exitSign.position.set(0.7, 1.16, 4.14);
      W.add(exitSign);

      // 低矮横梁（不封顶，保证俯视镜头可看清室内）
      var beamA = K.box(10.0, 0.16, 0.2, darkWood); beamA.position.set(0, 2.14, -1.7); W.add(beamA);
      var beamB = K.box(10.0, 0.16, 0.2, darkWood); beamB.position.set(0, 2.14, 0.6); W.add(beamB);
      // 墙裙石脚
      var skirtN = K.box(9.9, 0.4, 0.1, darkWood); skirtN.position.set(0, 0, -3.88); W.add(skirtN);
      var skirtW = K.box(0.1, 0.4, 7.8, darkWood); skirtW.position.set(-4.88, 0, 0); W.add(skirtW);
      var skirtE = K.box(0.1, 0.4, 7.8, darkWood); skirtE.position.set(4.88, 0, 0); W.add(skirtE);

      /* ---------- 陈年旧戏箱堆（装饰 + 马灯底座） ---------- */
      function oldCrate(x, z, w, h, d, ry, shade) {
        var cg = new T.Group();
        cg.position.set(x, 0, z);
        cg.rotation.y = ry || 0;
        var mat = K.std(shade || 0xb49e84, { map: K.texLib.wood(), roughness: 0.93 });
        var body = K.box(w, h, d, mat); cg.add(body);
        var lid = K.box(w + 0.04, 0.09, d + 0.04, K.std(0x6a5a48, { map: K.texLib.wood(), roughness: 0.9 }));
        lid.position.y = h; cg.add(lid);
        var band1 = K.box(0.07, h + 0.04, d + 0.05, K.std(0x4a4038, { roughness: 0.75, metalness: 0.25 }));
        band1.position.set(-w * 0.3, 0, 0); cg.add(band1);
        var band2 = K.box(0.07, h + 0.04, d + 0.05, K.std(0x4a4038, { roughness: 0.75, metalness: 0.25 }));
        band2.position.set(w * 0.3, 0, 0); cg.add(band2);
        var sh = K.blobShadow(w * 1.35, d * 1.45, 0.32); cg.add(sh);
        W.add(cg);
      }
      // 北西箱堆（马灯放在其顶）
      oldCrate(-2.7, -2.9, 1.22, 0.72, 1.06, 0.04, 0xac967c);
      oldCrate(-2.95, -3.15, 0.82, 0.46, 0.7, -0.08, 0x9c866c);
      var crateTopY = 0.72 + 0.09;
      // 北中木箱
      oldCrate(-0.4, -3.35, 1.02, 0.62, 0.58, -0.05, 0xb6a086);
      // 东北木箱
      oldCrate(3.5, -2.95, 1.08, 0.68, 0.74, 0.06, 0xa89076);
      oldCrate(3.65, -3.18, 0.72, 0.44, 0.56, -0.1, 0x968066);
      // 西墙木桶
      var barrel = K.cyl(0.3, 0.34, 0.82, K.std(0x8a6a4e, { map: K.texLib.wood(), roughness: 0.9 }), 12);
      barrel.position.set(-4.45, 0, 0.1); W.add(barrel);
      var barrelBand1 = K.cyl(0.315, 0.315, 0.05, iron, 12); barrelBand1.position.set(-4.45, 0.22, 0.1); W.add(barrelBand1);
      var barrelBand2 = K.cyl(0.33, 0.33, 0.05, iron, 12); barrelBand2.position.set(-4.45, 0.6, 0.1); W.add(barrelBand2);

      /* ---------- 地窖马灯（p4_3） ---------- */
      var lampGroup = new T.Group();
      lampGroup.position.set(-2.55, crateTopY, -2.42);
      W.add(lampGroup);
      var lmBase = K.box(0.3, 0.08, 0.24, iron); lampGroup.add(lmBase);
      var lmTank = K.cyl(0.1, 0.13, 0.14, brass, 10); lmTank.position.y = 0.08; lampGroup.add(lmTank);
      var lmGlassMat = K.std(0xffd9a0, {
        roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.72,
        emissive: CANDLE, emissiveIntensity: 0.06
      });
      var lmGlass = K.cyl(0.095, 0.11, 0.26, lmGlassMat, 12); lmGlass.position.y = 0.22; lampGroup.add(lmGlass);
      var lmCoreMat = K.basic(0xffd68a, { transparent: true, opacity: 0.15, depthWrite: false });
      var lmCore = new T.Mesh(new T.PlaneGeometry(0.3, 0.34), lmCoreMat);
      lmCore.position.set(0, 0.36, 0.12);
      lampGroup.add(lmCore);
      for (var lbi = 0; lbi < 4; lbi++) {
        var lbar = K.cyl(0.012, 0.012, 0.28, iron, 5);
        lbar.position.set(Math.cos(lbi * Math.PI / 2 + 0.4) * 0.105, 0.22, Math.sin(lbi * Math.PI / 2 + 0.4) * 0.105);
        lampGroup.add(lbar);
      }
      var lmCap = K.cyl(0.07, 0.12, 0.08, iron, 10); lmCap.position.y = 0.48; lampGroup.add(lmCap);
      var lmHandle = K.box(0.24, 0.035, 0.035, brass); lmHandle.position.set(0, 0.58, 0); lampGroup.add(lmHandle);
      var lmHandleL = K.box(0.035, 0.1, 0.035, brass); lmHandleL.position.set(-0.12, 0.5, 0); lampGroup.add(lmHandleL);
      var lmHandleR = K.box(0.035, 0.1, 0.035, brass); lmHandleR.position.set(0.12, 0.5, 0); lampGroup.add(lmHandleR);
      var lmShadow = K.blobShadow(0.6, 0.5, 0.28); lmShadow.position.set(0, 0.015, 0); lampGroup.add(lmShadow);
      var lampLight = new T.PointLight(CANDLE, 0, 11.5, 1.6);
      lampLight.position.set(-2.55, crateTopY + 0.5, -2.2);
      W.add(lampLight);
      var lampFill = new T.PointLight(0xffb463, 0, 10, 1.7);
      lampFill.position.set(-0.3, 1.7, -0.6);
      W.add(lampFill);
      ctx.reg('o_t4sp_lamp', lampGroup, { anchor: [-2.55, 1.35, -2.3], radius: 2.1 });

      /* ---------- 撬开的旧戏箱（刻字 + 手抄戏本） ---------- */
      var chestGroup = new T.Group();
      chestGroup.position.set(1.5, 0, -2.95);
      W.add(chestGroup);
      var ocBody = K.box(1.38, 0.56, 0.78, oldWood); chestGroup.add(ocBody);
      var ocTrim = K.box(1.42, 0.07, 0.82, K.std(0x4a4038, { roughness: 0.75, metalness: 0.25 }));
      ocTrim.position.y = 0.03; chestGroup.add(ocTrim);
      var ocBandL = K.box(0.07, 0.6, 0.84, K.std(0x4a4038, { roughness: 0.75, metalness: 0.25 }));
      ocBandL.position.set(-0.42, 0, 0); chestGroup.add(ocBandL);
      var ocBandR = K.box(0.07, 0.6, 0.84, K.std(0x4a4038, { roughness: 0.75, metalness: 0.25 }));
      ocBandR.position.set(0.42, 0, 0); chestGroup.add(ocBandR);
      // 掀开的箱盖（向后立起）
      var ocLidPivot = new T.Group();
      ocLidPivot.position.set(0, 0.56, -0.39);
      ocLidPivot.rotation.x = -1.9;
      chestGroup.add(ocLidPivot);
      var ocLid = K.box(1.42, 0.1, 0.82, oldWood);
      ocLid.position.set(0, 0, 0.41);
      ocLidPivot.add(ocLid);
      // 箱盖内侧刻字
      var carve = K.plane(0.86, 0.46, K.std(0xffffff, {
        map: K.textTex('nt_t4sp_carve', ['戏未唱完', '人先散场'], {
          w: 256, h: 150, bg: '#2e2016', color: '#dcc79a', fontSize: 40, lineHeight: 54,
          border: '#5a3a22', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.9, emissive: 0x22160c, emissiveIntensity: 0.45
      }));
      carve.position.set(0, 0.08, 0.4);
      carve.rotation.x = Math.PI / 2;
      ocLidPivot.add(carve);
      // 箱内暗腔与戏本
      var ocCavity = K.box(1.2, 0.02, 0.62, K.std(0x120c09, { roughness: 0.96 }));
      ocCavity.position.set(0, 0.565, 0); chestGroup.add(ocCavity);
      var bookGroup = new T.Group();
      bookGroup.position.set(0.06, 0.62, 0.02);
      bookGroup.rotation.y = -0.22;
      chestGroup.add(bookGroup);
      var bookCover = K.box(0.42, 0.06, 0.3, K.std(0x7a1a14, { roughness: 0.85 })); bookGroup.add(bookCover);
      var bookPages = K.box(0.38, 0.05, 0.26, paperMat); bookPages.position.y = 0.055; bookGroup.add(bookPages);
      var bookTitle = K.plane(0.34, 0.2, K.std(0xffffff, {
        map: K.textTex('nt_t4sp_bookname', '手抄戏本', {
          w: 192, h: 112, bg: '#e0d2b2', color: '#3a1c12', fontSize: 32,
          border: '#8a6a2a', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.9, emissive: 0x241c0e, emissiveIntensity: 0.35
      }));
      bookTitle.rotation.x = -Math.PI / 2;
      bookTitle.position.set(0, 0.108, 0.0);
      bookGroup.add(bookTitle);
      var bookGlowMat = K.basic(0xffd68a, { transparent: true, opacity: 0, depthWrite: false });
      var bookGlow = new T.Mesh(new T.PlaneGeometry(0.85, 0.65), bookGlowMat);
      bookGlow.rotation.x = -Math.PI / 2;
      bookGlow.position.set(0, 0.59, 0.02);
      chestGroup.add(bookGlow);
      var ocShadow = K.blobShadow(1.8, 1.15, 0.34); chestGroup.add(ocShadow);
      ctx.reg('o_t4sp_chest', chestGroup, { anchor: [1.5, 1.15, -2.55], radius: 2.0 });

      /* ---------- 吊杆铁索（头顶垂挂） ---------- */
      var hookGroup = new T.Group();
      hookGroup.position.set(2.15, 0, 0.4);
      W.add(hookGroup);
      var pulley = K.cyl(0.11, 0.11, 0.08, iron, 12);
      pulley.rotation.z = Math.PI / 2;
      pulley.position.set(0, 2.02, 0);
      hookGroup.add(pulley);
      var hookArm = K.box(0.06, 0.32, 0.06, darkWood);
      hookArm.position.set(0, 2.1, 0);
      hookGroup.add(hookArm);
      var chainDefs = [
        { x: 0, z: 0, len: 1.55 },
        { x: -0.32, z: 0.14, len: 1.15 },
        { x: 0.3, z: -0.12, len: 0.9 }
      ];
      for (var hci = 0; hci < chainDefs.length; hci++) {
        var hc = chainDefs[hci];
        var chain = K.cyl(0.018, 0.018, hc.len, K.std(0x4a4a4c, { metalness: 0.45, roughness: 0.55 }), 6);
        chain.position.set(hc.x, 2.02 - hc.len, hc.z);
        hookGroup.add(chain);
        var hookRing = new T.Mesh(new T.TorusGeometry(0.075, 0.02, 6, 12), iron);
        hookRing.position.set(hc.x, 2.02 - hc.len - 0.08, hc.z);
        hookGroup.add(hookRing);
        var hookTip = K.box(0.035, 0.16, 0.035, iron);
        hookTip.position.set(hc.x + 0.06, 2.02 - hc.len - 0.24, hc.z);
        hookGroup.add(hookTip);
      }
      ctx.reg('o_t4sp_hook', hookGroup, { anchor: [2.15, 1.9, 0.4], radius: 2.0 });

      // 其他装饰铁索与吊环
      var decoChains = [[-3.4, -1.5, 0.9], [-0.8, -0.9, 1.2], [3.6, 1.5, 0.8], [-2.2, 1.8, 1.0]];
      for (var dci = 0; dci < decoChains.length; dci++) {
        var dch = decoChains[dci];
        var dchain = K.cyl(0.016, 0.016, dch[2], iron, 6);
        dchain.position.set(dch[0], 2.14 - dch[2], dch[1]);
        W.add(dchain);
        var dh = new T.Mesh(new T.TorusGeometry(0.06, 0.016, 5, 10), iron);
        dh.position.set(dch[0], 2.14 - dch[2] - 0.06, dch[1]);
        W.add(dh);
      }

      /* ---------- 灯光 ---------- */
      var coldFill = new T.PointLight(0x7f9ab4, 0.62, 10, 1.7);
      coldFill.position.set(0, 1.9, 2.6);
      W.add(coldFill);
      var stairLight = new T.PointLight(0x8fb4c8, 0.5, 6, 1.8);
      stairLight.position.set(0, 1.6, 3.4);
      W.add(stairLight);
      var centerDim = new T.PointLight(0x6a7c8e, 0.36, 11, 1.6);
      centerDim.position.set(0, 2.0, -0.2);
      W.add(centerDim);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 46, mode: 'dust', color: 0xc8bca6, size: 0.03, opacity: 0.16,
        area: { x: 0, z: 0, y: 2.1, w: 8, d: 6, h: 2.0 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var lampOn = false;
      var lampCur = 0;

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        lampOn = !!(fl.t4_cellar_done || so.p4_3);
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        lampCur += ((lampOn ? 1 : 0) - lampCur) * Math.min(1, dt * 2.2);
        var fk = 0.9 + Math.sin(t * 7.5) * 0.07 + Math.sin(t * 13.4) * 0.035;
        lampLight.intensity = lampCur * 2.7 * fk;
        lampFill.intensity = lampCur * 1.05 * fk;
        lmGlassMat.emissiveIntensity = 0.06 + lampCur * 2.2 * fk;
        lmGlassMat.opacity = 0.72 - lampCur * 0.25;
        lmCoreMat.opacity = lampCur * 0.62 * fk;
        bookGlowMat.opacity = lampCur * 0.34;
        moonGlowMat.opacity = 0.42 + Math.sin(t * 1.2) * 0.06;
        coldFill.intensity = 0.62 - lampCur * 0.26 + Math.sin(t * 0.9) * 0.02;
        stairLight.intensity = 0.5 + Math.sin(t * 1.4 + 0.8) * 0.03;
        centerDim.intensity = 0.36 - lampCur * 0.12 + Math.sin(t * 0.8 + 0.3) * 0.015;

        // 铁索轻晃
        hookGroup.rotation.z = Math.sin(t * 0.85) * 0.035;
        hookGroup.rotation.x = Math.cos(t * 0.7) * 0.02;

        dust.userData.update(dt);
      });
    }
  };
})(window);
