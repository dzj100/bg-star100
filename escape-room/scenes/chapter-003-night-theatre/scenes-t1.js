/**
 * scenes-t1.js — T1 售票前厅 程序化场景（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t1
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;
  var MOON = 0x8ea6b2;

  SCENES.t1 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: -3.4, z: 3.2, face: 2.35 },
    lighting: {
      hemiSky: 0x8494a4, hemiGround: 0x30201a, hemiIntensity: 0.82,
      ambColor: 0x9c8878, ambIntensity: 0.3,
      dirColor: 0xa9bdd0, dirIntensity: 0.5,
      bg: 0x0b0806, ringColor: GOLD_LIT
    },
    colliders: [
      { x: -2.8, z: -4.85, w: 3.5, d: 1.05 },   // 售票窗
      { x: -5.65, z: 3.1, w: 1.1, d: 2.5 },     // 堵门的戏箱
      { x: 3.3, z: 1.0, r: 0.82 },              // 戏箱
      { x: 5.05, z: 4.05, w: 1.0, d: 0.65 },    // 角落木柜
      { x: -5.7, z: 0.2, r: 0.32 },             // 柱
      { x: 5.7, z: 0.2, r: 0.32 }               // 柱
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.85;

      /* ---------- 贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorStagePlank();
      var latticeTex = K.texLib.wallLattice();
      var plasterTex = K.texLib.wallPlaster();

      var floorMat = K.std(0xffffff, { map: floorTex, roughness: 0.92 });
      var wallMat = K.std(0xffffff, { map: latticeTex, roughness: 0.9 });
      var plasterMat = K.std(0xffffff, { map: plasterTex, roughness: 0.95 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var paperMat = K.std(0xd8c7a2, { roughness: 0.92 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(13, 11, floorMat);
      W.add(floor);
      // 中央旧红毯
      var rug = K.ground(4.8, 3.2, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      rug.position.set(0, 0.015, 0.6);
      W.add(rug);

      /* ---------- 墙体 ---------- */
      var north = K.box(13.3, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, wallMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, wallMat); east.position.set(6.5, 0, 0); W.add(east);
      var south = K.box(13.3, 1.25, 0.24, plasterMat); south.position.set(0, 0, 5.5); W.add(south);

      // 墙裙
      var skirtN = K.box(13.1, 0.5, 0.12, darkWood); skirtN.position.set(0, 0, -5.38); W.add(skirtN);
      var skirtW = K.box(0.12, 0.5, 11.0, darkWood); skirtW.position.set(-6.38, 0, 0); W.add(skirtW);
      var skirtE = K.box(0.12, 0.5, 11.0, darkWood); skirtE.position.set(6.38, 0, 0); W.add(skirtE);

      // 梁柱
      function pillar(x, z) {
        var p = K.cyl(0.22, 0.25, WALL_H, redWood, 12);
        p.position.set(x, 0, z);
        var base = K.cyl(0.3, 0.34, 0.22, K.std(0x2c1f18, { roughness: 0.8 }), 12);
        base.position.set(x, 0, z);
        var ring = K.cyl(0.27, 0.27, 0.08, brass, 12);
        ring.position.set(x, 0.78, z);
        W.add(p); W.add(base); W.add(ring);
      }
      pillar(-5.7, 0.2);
      pillar(5.7, 0.2);

      // 吊灯横梁
      var beam = K.box(13.0, 0.18, 0.22, darkWood);
      beam.position.set(0, 2.48, -1.15);
      W.add(beam);

      /* ---------- 匾额「人和台」 ---------- */
      var plaque = K.plane(1.7, 0.42, K.std(0xffffff, {
        map: K.textTex('nt_t1_plaque', '人和台', {
          w: 384, h: 96, bg: '#1c1110', color: '#e7c66a', fontSize: 58,
          border: '#8a6a2a', borderWidth: 5, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.8, emissive: 0x241607, emissiveIntensity: 0.45
      }));
      plaque.position.set(-2.8, 2.42, -5.34);
      W.add(plaque);

      /* ---------- 售票窗（北墙西侧） ---------- */
      var counter = new T.Group();
      counter.position.set(-2.8, 0, -4.95);
      W.add(counter);
      var cBody = K.box(3.4, 0.95, 0.8, redWood); counter.add(cBody);
      for (var ci = 0; ci < 3; ci++) {
        var cPanel = K.box(0.86, 0.62, 0.05, darkWood);
        cPanel.position.set(-1.05 + ci * 1.05, 0.14, 0.4);
        counter.add(cPanel);
        var cTrim = K.box(0.68, 0.44, 0.025, K.std(0xc0a080, { map: K.texLib.wood(), roughness: 0.8 }));
        cTrim.position.set(-1.05 + ci * 1.05, 0.23, 0.43);
        counter.add(cTrim);
      }
      var cTop = K.box(3.6, 0.08, 0.95, darkWood); cTop.position.set(0, 0.95, 0.05); counter.add(cTop);
      var cEdge = K.box(3.62, 0.04, 0.06, brass); cEdge.position.set(0, 0.93, 0.52); counter.add(cEdge);

      // 售票窗洞与木格
      var winDark = K.plane(2.0, 1.05, K.std(0x0c0806, { roughness: 0.95 }));
      winDark.position.set(0, 1.28, -0.38);
      counter.add(winDark);
      for (var wi = 0; wi < 5; wi++) {
        var bar = K.box(0.055, 1.05, 0.06, darkWood);
        bar.position.set(-0.8 + wi * 0.4, 1.28, -0.34);
        counter.add(bar);
      }
      var barH1 = K.box(2.0, 0.055, 0.06, darkWood); barH1.position.set(0, 1.78, -0.34); counter.add(barH1);
      var frameL = K.box(0.12, 1.35, 0.14, redWood); frameL.position.set(-1.06, 1.12, -0.34); counter.add(frameL);
      var frameR = K.box(0.12, 1.35, 0.14, redWood); frameR.position.set(1.06, 1.12, -0.34); counter.add(frameR);
      var frameT = K.box(2.24, 0.12, 0.14, redWood); frameT.position.set(0, 2.35, -0.34); counter.add(frameT);
      var winSign = K.plane(0.8, 0.3, K.std(0xffffff, {
        map: K.textTex('nt_t1_ticket', '售票', {
          w: 192, h: 72, bg: '#1c1110', color: '#e7c66a', fontSize: 44,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.8, emissive: 0x201408, emissiveIntensity: 0.4
      }));
      winSign.position.set(0, 2.0, -0.3);
      counter.add(winSign);

      // 柜台上的售票簿
      var ledger = K.box(0.4, 0.045, 0.28, paperMat);
      ledger.position.set(-0.95, 1.03, 0.18);
      counter.add(ledger);
      var ledgerPage = K.ground(0.34, 0.22, K.std(0xffffff, {
        map: K.textTex('nt_t1_ledger', ['售票簿', '九月初七 满座'], {
          w: 256, h: 160, bg: '#e2d3b0', color: '#3a1c12', fontSize: 24, lineHeight: 40,
          border: '#7a1a14', borderWidth: 4, paper: 'plain'
        }),
        roughness: 0.9, emissive: 0x1e150a, emissiveIntensity: 0.35
      }));
      ledgerPage.position.set(-0.95, 1.078, 0.18);
      counter.add(ledgerPage);
      // 柜台上的铜铃
      var bell = K.sphere(0.06, brass, 10);
      bell.scale.set(1, 0.8, 1);
      bell.position.set(0.85, 1.08, 0.16);
      counter.add(bell);
      ctx.reg('o_t1_counter', counter, { offset: [0, 1.15, 0.55], radius: 2.0 });

      /* ---------- 水牌（北墙中部，点灯后显字） ---------- */
      var shuipai = new T.Group();
      shuipai.position.set(0.45, 0.95, -5.32);
      W.add(shuipai);
      var spBoard = K.box(1.08, 1.9, 0.08, darkWood); shuipai.add(spBoard);
      var spFrameT = K.box(1.2, 0.08, 0.1, brass); spFrameT.position.set(0, 1.88, 0.03); shuipai.add(spFrameT);
      var spFrameB = K.box(1.2, 0.08, 0.1, brass); spFrameB.position.set(0, -0.04, 0.03); shuipai.add(spFrameB);

      var spDim = K.plane(0.86, 1.72, K.std(0xffffff, {
        map: K.textTex('nt_t1_shuipai_dim', '封箱大戏', {
          w: 128, h: 384, bg: '#1c120d', color: '#8a6a35', vertical: true, fontSize: 62,
          pad: 26, border: '#3a2a1c', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.86, emissive: 0x1a1208, emissiveIntensity: 0.5
      }));
      spDim.position.set(0, 0.1, 0.05);
      shuipai.add(spDim);

      var spLitHead = K.plane(0.82, 0.22, K.std(0xffffff, {
        map: K.textTex('nt_t1_shuipai_head', '今夜封箱', {
          w: 256, h: 72, bg: '#22140d', color: '#f0cf7a', fontSize: 40,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.85, emissive: 0x3a2a0a, emissiveIntensity: 0.85
      }));
      spLitHead.position.set(0, 1.58, 0.054);
      spLitHead.visible = false;
      shuipai.add(spLitHead);

      var spLit1 = K.plane(0.36, 1.18, K.std(0xffffff, {
        map: K.textTex('nt_t1_shuipai_l1', '目连救母', {
          w: 96, h: 320, bg: '#22140d', color: '#f0cf7a', vertical: true, fontSize: 56,
          pad: 14, border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.85, emissive: 0x3a2a0a, emissiveIntensity: 0.85
      }));
      spLit1.position.set(0.2, 0.29, 0.054);
      spLit1.visible = false;
      shuipai.add(spLit1);

      var spLit2 = K.plane(0.36, 1.18, K.std(0xffffff, {
        map: K.textTex('nt_t1_shuipai_l2', '沈浮生主演', {
          w: 96, h: 360, bg: '#22140d', color: '#f0cf7a', vertical: true, fontSize: 46,
          pad: 12, border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.85, emissive: 0x3a2a0a, emissiveIntensity: 0.85
      }));
      spLit2.position.set(-0.2, 0.29, 0.054);
      spLit2.visible = false;
      shuipai.add(spLit2);

      var spLitNote = K.plane(0.9, 0.16, K.std(0xffffff, {
        map: K.textTex('nt_t1_shuipai_note', '开锣前，先亮台灯', {
          w: 384, h: 72, bg: '#2a1810', color: '#e7c66a', fontSize: 28,
          border: '#8a6a2a', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.88, emissive: 0x33230a, emissiveIntensity: 0.75
      }));
      spLitNote.position.set(0, 0.06, 0.055);
      spLitNote.visible = false;
      shuipai.add(spLitNote);
      var shuipaiLit = [spLitHead, spLit1, spLit2, spLitNote];
      ctx.reg('o_t1_shuipai', shuipai, { offset: [0, 0.55, 0.22], radius: 2.2 });

      /* ---------- 旧海报（北墙东段，点灯后可读） ---------- */
      var posterGroup = new T.Group();
      posterGroup.position.set(2.75, 1.0, -5.34);
      W.add(posterGroup);
      var posterBack = K.box(1.42, 1.74, 0.06, darkWood);
      posterBack.position.set(0, -0.06, -0.02);
      posterGroup.add(posterBack);
      var posterRodT = K.box(1.5, 0.06, 0.09, brass); posterRodT.position.set(0, 1.68, 0.03); posterGroup.add(posterRodT);
      var posterRodB = K.box(1.5, 0.06, 0.09, brass); posterRodB.position.set(0, -0.06, 0.03); posterGroup.add(posterRodB);

      var posterDimTex = K.tex('nt_t1_poster_dim', 256, 330, function (ctx2, w, h) {
        ctx2.fillStyle = '#5c4d3d'; ctx2.fillRect(0, 0, w, h);
        for (var i = 0; i < 80; i++) {
          ctx2.fillStyle = 'rgba(20,14,10,' + (Math.random() * 0.16) + ')';
          ctx2.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 12, 1 + Math.random() * 4);
        }
        ctx2.strokeStyle = 'rgba(90,70,44,0.7)'; ctx2.lineWidth = 6; ctx2.strokeRect(12, 12, w - 24, h - 24);
        ctx2.fillStyle = 'rgba(30,22,16,0.85)'; ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
        ctx2.font = '700 92px "KaiTi","STKaiti",serif';
        ctx2.fillText('封', w / 2, h * 0.32);
        ctx2.fillText('箱', w / 2, h * 0.68);
      });
      var posterLitTex = K.tex('nt_t1_poster_lit', 256, 330, function (ctx2, w, h) {
        ctx2.fillStyle = '#cfbd95'; ctx2.fillRect(0, 0, w, h);
        for (var i = 0; i < 90; i++) {
          ctx2.fillStyle = 'rgba(110,84,48,' + (Math.random() * 0.13) + ')';
          ctx2.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 14, 1 + Math.random() * 5);
        }
        ctx2.strokeStyle = '#8f1b15'; ctx2.lineWidth = 8; ctx2.strokeRect(12, 12, w - 24, h - 24);
        ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
        ctx2.fillStyle = '#32150e'; ctx2.font = '700 27px "KaiTi","STKaiti",serif';
        ctx2.fillText('民国八年', w / 2, 60);
        ctx2.fillStyle = '#8f1b15'; ctx2.font = '700 42px "KaiTi","STKaiti",serif';
        ctx2.fillText('九月初七', w / 2, 110);
        ctx2.fillStyle = '#32150e'; ctx2.font = '700 32px "KaiTi","STKaiti",serif';
        ctx2.fillText('封箱大戏', w / 2, 164);
        ctx2.font = '700 34px "KaiTi","STKaiti",serif';
        ctx2.fillText('《目连救母》', w / 2, 214);
        ctx2.fillStyle = '#5e1410'; ctx2.font = '700 30px "KaiTi","STKaiti",serif';
        ctx2.fillText('沈浮生绝唱', w / 2, 264);
        // 朱印
        ctx2.strokeStyle = '#a8241b'; ctx2.lineWidth = 4; ctx2.strokeRect(24, h - 78, 46, 46);
        ctx2.fillStyle = '#a8241b'; ctx2.font = '700 22px "KaiTi","STKaiti",serif';
        ctx2.fillText('同春', 47, h - 55);
        // 被撕去的右下角
        ctx2.fillStyle = '#120c09';
        ctx2.beginPath(); ctx2.moveTo(w, h - 72); ctx2.lineTo(w - 72, h); ctx2.lineTo(w, h); ctx2.closePath(); ctx2.fill();
      });

      var posterDim = K.plane(1.25, 1.62, K.std(0xffffff, {
        map: posterDimTex, roughness: 0.92, emissive: 0x140c07, emissiveIntensity: 0.45
      }));
      posterDim.position.set(0, 0, 0.025);
      posterGroup.add(posterDim);
      var posterLit = K.plane(1.25, 1.62, K.std(0xffffff, {
        map: posterLitTex, roughness: 0.9, emissive: 0x2a1c0e, emissiveIntensity: 0.6
      }));
      posterLit.position.set(0, 0, 0.03);
      posterLit.visible = false;
      posterGroup.add(posterLit);
      ctx.reg('o_t1_poster', posterGroup, { anchor: [2.75, 1.85, -4.92], radius: 2.2 });

      /* ---------- 四盏宫灯（吊灯谜题） ---------- */
      var chain = K.lanternChain(4, {
        spacing: 2.15, r: 0.26, cord: 0.52, intensity: 1.85, distance: 10.5, color: CANDLE
      });
      chain.position.set(0, 1.72, -1.15);
      W.add(chain);
      ctx.reg('o_t1_lamp', chain, { anchor: [0, 1.95, -1.15], radius: 2.2 });

      // 前厅冷色补光（点亮后减弱）
      var coldFill = new T.PointLight(0x6f8ea6, 0.62, 14, 1.65);
      coldFill.position.set(0, 2.4, 2.4);
      W.add(coldFill);

      // 东南角补光（火柴柜与戏箱）
      var cornerFill = new T.PointLight(0x8ea4b4, 0.55, 6.5, 1.7);
      cornerFill.position.set(4.3, 1.9, 3.3);
      W.add(cornerFill);

      /* ---------- 戏箱（四位铜码锁） ---------- */
      var boxGroup = new T.Group();
      boxGroup.position.set(3.3, 0, 1.0);
      boxGroup.rotation.y = -0.35;
      W.add(boxGroup);
      var boxBody = K.box(1.15, 0.58, 0.78, redWood); boxGroup.add(boxBody);
      [[-0.5, 0.3, 0.34], [0.5, 0.3, 0.34], [-0.5, 0.3, -0.34], [0.5, 0.3, -0.34]].forEach(function (p) {
        var corner = K.box(0.1, 0.56, 0.1, brass);
        corner.position.set(p[0], 0.01, p[2]);
        boxGroup.add(corner);
      });
      var boxLidPivot = new T.Group();
      boxLidPivot.position.set(0, 0.58, -0.39);
      var boxLid = K.box(1.18, 0.14, 0.82, redWood);
      boxLid.position.set(0, 0, 0.39);
      boxLidPivot.add(boxLid);
      var boxLidTrim = K.box(1.2, 0.04, 0.1, brass);
      boxLidTrim.position.set(0, 0.13, 0.39);
      boxLidPivot.add(boxLidTrim);
      boxGroup.add(boxLidPivot);

      var boxLockPlate = K.box(0.68, 0.26, 0.05, brass);
      boxLockPlate.position.set(0, 0.25, 0.38);
      boxGroup.add(boxLockPlate);
      for (var di = 0; di < 4; di++) {
        var dial = K.cyl(0.045, 0.045, 0.05, K.std(0x2a1c14, { metalness: 0.4, roughness: 0.6 }), 10);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(-0.21 + di * 0.14, 0.38, 0.42);
        boxGroup.add(dial);
      }
      var boxGlowMat = K.basic(0xffcf8a, { transparent: true, opacity: 0, depthWrite: false });
      var boxInnerGlow = K.ground(0.95, 0.6, boxGlowMat);
      boxInnerGlow.position.set(0, 0.585, 0);
      boxGroup.add(boxInnerGlow);
      var boxProps = new T.Group();
      boxProps.position.y = 0.58;
      boxProps.visible = false;
      var keyProp = K.box(0.05, 0.05, 0.28, brass); keyProp.position.set(-0.18, 0.04, 0.05); keyProp.rotation.y = 0.4; boxProps.add(keyProp);
      var keyRing = K.cyl(0.07, 0.07, 0.03, brass, 10); keyRing.rotation.x = Math.PI / 2; keyRing.position.set(-0.24, 0.06, 0.18); boxProps.add(keyRing);
      var paperProp = K.ground(0.34, 0.26, K.std(0xd8c7a2, { roughness: 0.95 }));
      paperProp.position.set(0.2, 0.015, -0.06);
      paperProp.rotation.y = -0.3;
      boxProps.add(paperProp);
      boxGroup.add(boxProps);
      var boxShadow = K.blobShadow(1.5, 1.1, 0.34);
      boxShadow.position.y = 0.012;
      boxGroup.add(boxShadow);
      var boxLight = new T.PointLight(CANDLE, 0, 3.4, 1.8);
      boxLight.position.set(3.3, 0.95, 1.0);
      W.add(boxLight);
      ctx.reg('o_t1_box', boxGroup, { offset: [0, 0.7, 0], radius: 2.2 });

      /* ---------- 封死的楼门（西墙南段） ---------- */
      var frontGroup = new T.Group();
      frontGroup.position.set(-6.36, 0, 3.1);
      frontGroup.rotation.y = Math.PI / 2;
      W.add(frontGroup);
      var doorBase = K.box(2.5, 2.55, 0.1, redWood); frontGroup.add(doorBase);
      var doorSeam = K.box(0.05, 2.45, 0.04, darkWood); doorSeam.position.set(0, 0.05, 0.06); frontGroup.add(doorSeam);
      var knockL = K.sphere(0.07, brass, 10); knockL.position.set(-0.35, 1.1, 0.08); frontGroup.add(knockL);
      var knockR = K.sphere(0.07, brass, 10); knockR.position.set(0.35, 1.1, 0.08); frontGroup.add(knockR);
      var seal = K.plane(2.3, 2.4, K.std(0xffffff, {
        map: K.textTex('nt_t1_sealed', '封', {
          w: 256, h: 256, bg: '#8f1b15', color: '#e7c66a', fontSize: 180,
          border: '#c9a24a', borderWidth: 6, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.88, emissive: 0x260806, emissiveIntensity: 0.5
      }));
      seal.position.set(0, 0.08, 0.085);
      frontGroup.add(seal);
      var stripMat = K.std(0xffffff, { map: K.texLib.redPaper(), roughness: 0.9, emissive: 0x1e0605, emissiveIntensity: 0.5 });
      var strip1 = K.box(3.0, 0.15, 0.02, stripMat);
      strip1.position.set(0, 1.12, 0.12); strip1.rotation.z = 0.5; frontGroup.add(strip1);
      var strip2 = K.box(3.0, 0.15, 0.02, stripMat);
      strip2.position.set(0, 1.12, 0.13); strip2.rotation.z = -0.5; frontGroup.add(strip2);
      ctx.reg('o_t1_frontdoor', frontGroup, { anchor: [-5.65, 1.25, 3.1], radius: 2.0 });

      // 堵门戏箱（装饰 + 碰撞在 colliders 中）
      function propChest(x, z, w, h, d, ry) {
        var cg = new T.Group();
        cg.position.set(x, 0, z);
        cg.rotation.y = ry || 0;
        var body = K.box(w, h, d, redWood); cg.add(body);
        var band1 = K.box(w + 0.03, 0.06, d + 0.03, brass); band1.position.y = h - 0.07; cg.add(band1);
        var band2 = K.box(0.08, h + 0.03, d + 0.03, brass); band2.position.set(-w * 0.25, 0, 0); cg.add(band2);
        var band3 = K.box(0.08, h + 0.03, d + 0.03, brass); band3.position.set(w * 0.25, 0, 0); cg.add(band3);
        var sh = K.blobShadow(w * 1.3, d * 1.3, 0.32); cg.add(sh);
        W.add(cg);
      }
      propChest(-6.02, 2.55, 0.72, 0.62, 1.05, 0);
      propChest(-6.02, 3.7, 0.72, 0.74, 1.05, 0);
      propChest(-6.06, 3.1, 0.68, 0.5, 1.0, 0);

      /* ---------- 后台门（北墙东端） ---------- */
      var backGroup = new T.Group();
      backGroup.position.set(5.35, 0, -5.34);
      W.add(backGroup);
      var backVoid = K.plane(1.52, 2.32, K.std(0x060403, { roughness: 0.95 }));
      backVoid.position.set(0, 0.02, -0.02);
      backGroup.add(backVoid);
      var bFrameL = K.box(0.14, 2.3, 0.18, darkWood); bFrameL.position.set(-0.8, 0, 0.04); backGroup.add(bFrameL);
      var bFrameR = K.box(0.14, 2.3, 0.18, darkWood); bFrameR.position.set(0.8, 0, 0.04); backGroup.add(bFrameR);
      var bFrameT = K.box(1.74, 0.16, 0.18, darkWood); bFrameT.position.set(0, 2.28, 0.04); backGroup.add(bFrameT);
      var backHinge = new T.Group();
      backHinge.position.set(-0.66, 0, 0.065);
      backGroup.add(backHinge);
      var backPanel = K.box(1.32, 2.24, 0.09, K.std(0xe0cbb4, { map: K.texLib.wood(), roughness: 0.82 }));
      backPanel.position.set(0.66, 0.01, 0);
      backHinge.add(backPanel);
      var backInset = K.box(0.9, 1.4, 0.03, darkWood);
      backInset.position.set(0.66, 0.42, 0.06);
      backHinge.add(backInset);
      var backLock = K.box(0.18, 0.24, 0.08, brass);
      backLock.position.set(1.08, 0.98, 0.09);
      backHinge.add(backLock);
      var backKeyhole = K.box(0.045, 0.09, 0.02, K.std(0x1a100c, { roughness: 0.8 }));
      backKeyhole.position.set(1.08, 1.05, 0.14);
      backHinge.add(backKeyhole);
      ctx.reg('o_t1_backdoor', backGroup, { anchor: [5.35, 1.25, -4.95], radius: 2.0 });

      /* ---------- 角落木柜 + 火柴 ---------- */
      var cabinet = new T.Group();
      cabinet.position.set(5.05, 0, 4.05);
      W.add(cabinet);
      var cabBody = K.box(0.9, 0.72, 0.55, darkWood); cabinet.add(cabBody);
      var cabTop = K.box(1.0, 0.06, 0.64, redWood); cabTop.position.y = 0.72; cabinet.add(cabTop);
      var cabFront = K.box(0.62, 0.5, 0.03, K.std(0xc9b096, { map: K.texLib.wood(), roughness: 0.82 }));
      cabFront.position.set(0, 0.11, 0.285); cabinet.add(cabFront);
      var jar = K.cyl(0.09, 0.12, 0.2, K.std(0x3c3a36, { roughness: 0.75 }), 10);
      jar.position.set(-0.3, 0.78, 0.02); cabinet.add(jar);
      var cabShadow = K.blobShadow(1.25, 0.85, 0.3); cabinet.add(cabShadow);

      var matchGroup = new T.Group();
      matchGroup.position.set(5.05, 0.79, 4.05);
      var mbox = K.box(0.24, 0.08, 0.15, K.std(0xc23a2a, { roughness: 0.8, emissive: 0x2a0605, emissiveIntensity: 0.35 }));
      matchGroup.add(mbox);
      var mlabel = K.box(0.15, 0.088, 0.11, K.std(0xe8dcc0, { roughness: 0.9 }));
      mlabel.position.set(0, 0.004, 0);
      matchGroup.add(mlabel);
      W.add(matchGroup);
      ctx.reg('o_t1_matches', matchGroup, { offset: [0, 0.14, 0], radius: 1.9 });

      /* ---------- 脸谱挂饰（东墙南段） ---------- */
      var maskGroup = new T.Group();
      maskGroup.position.set(6.34, 1.65, 1.85);
      maskGroup.rotation.y = -Math.PI / 2;
      var maskFrame = K.box(0.68, 0.84, 0.05, darkWood);
      maskFrame.position.set(0, -0.04, -0.02);
      maskGroup.add(maskFrame);
      var maskArt = K.plane(0.58, 0.74, K.std(0xffffff, {
        map: K.texLib.operaMask('red'), roughness: 0.82, emissive: 0x1a0c08, emissiveIntensity: 0.42
      }));
      maskArt.position.set(0, 0.01, 0.04);
      maskGroup.add(maskArt);
      W.add(maskGroup);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 80, mode: 'dust', color: 0xd8c6a8, size: 0.035, opacity: 0.22,
        area: { x: 0, z: -0.5, y: 2.45, w: 11, d: 8, h: 2.5 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var lampOn = false, lampSeq = 0;
      var boxOpenTarget = 0, boxOpenCur = 0;
      var doorOpenTarget = 0, doorOpenCur = 0;

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        lampOn = !!fl.t1_lamp_on;
        var boxOpen = !!(fl.t1_box_open || so.p1_2);
        var doorOpen = !!fl.t1_door_open;
        boxOpenTarget = boxOpen ? 1 : 0;
        doorOpenTarget = doorOpen ? 1 : 0;
        spDim.visible = !lampOn;
        for (var i = 0; i < shuipaiLit.length; i++) shuipaiLit[i].visible = lampOn;
        posterDim.visible = !lampOn;
        posterLit.visible = lampOn;
        backLock.visible = !doorOpen;
        if (!lampOn) {
          lampSeq = 0;
          chain.userData.setAll(false);
        }
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);
        if (lampOn) {
          lampSeq = Math.min(4.4, lampSeq + dt * 2.2);
          for (var i = 0; i < 4; i++) chain.userData.setLit(i, lampSeq >= i + 0.35);
        }
        chain.userData.update(dt, t);
        var lampBlend = Math.min(1, lampSeq / 4);
        coldFill.intensity = 0.62 - lampBlend * 0.36;
        cornerFill.intensity = 0.55 + Math.sin(t * 0.8 + 0.6) * 0.03;

        boxOpenCur += (boxOpenTarget - boxOpenCur) * Math.min(1, dt * 5);
        boxLidPivot.rotation.x = -1.12 * boxOpenCur;
        boxProps.visible = boxOpenCur > 0.35;
        boxGlowMat.opacity = 0.55 * boxOpenCur;
        boxLight.intensity = 0.9 * boxOpenCur;

        doorOpenCur += (doorOpenTarget - doorOpenCur) * Math.min(1, dt * 4);
        backHinge.rotation.y = -1.15 * doorOpenCur;

        dust.userData.update(dt);
      });
    }
  };
})(window);
