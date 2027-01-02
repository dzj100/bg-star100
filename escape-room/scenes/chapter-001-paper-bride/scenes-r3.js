/**
 * scenes-r3.js — R3 西厢·纸扎工坊 + 纸扎夹道（solo 分支）程序化场景
 * 挂到 global.ES_SCENES.r3 / global.ES_SCENES.r3_passage
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  /* =====================================================================
   * SCENE A：r3 西厢·纸扎工坊
   * ===================================================================== */
  SCENES.r3 = {
    bounds: { minX: -6, maxX: 6, minZ: -5, maxZ: 5 },
    spawn: { x: 0, z: 3.6, face: Math.PI },
    colliders: [
      { x: -2.2, z: -1.0, w: 0.95, d: 3.4 },   // 工作台（工序料箱）
      { x: 0.5, z: -1.2, r: 0.45 },            // 纸新娘半成品
      { x: 4.0, z: -4.3, r: 0.4 },             // 把门纸人原位（让开后不占出口区）
      { x: -3.9, z: -4.62, w: 2.0, d: 0.6 },   // 北墙工具架
      { x: 2.3, z: 1.8, w: 1.5, d: 1.0 },      // 半成品纸马
      { x: 5.5, z: 2.9, w: 0.9, d: 1.85 },     // 东墙颜料柜
      { x: -5.0, z: 4.0, w: 1.5, d: 1.3 },     // 西南宣纸堆
      { x: -5.35, z: -3.6, r: 0.42 },          // 西北竹篾捆
      { x: -5.3, z: 2.75, r: 0.35 }            // 西墙竹篾捆
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;

      /* ---------- 贴图 / 材质 ---------- */
      var wallTex = K.tex('r3_wall', 256, 256, function (c, w, h) {
        c.fillStyle = '#766854'; c.fillRect(0, 0, w, h);
        for (var x = 0; x < w; x += 16) {
          c.fillStyle = 'rgba(52,38,26,0.18)'; c.fillRect(x, 0, 2, h);
          c.fillStyle = 'rgba(200,180,140,0.06)'; c.fillRect(x + 3, 0, 5, h);
        }
        for (var i = 0; i < 90; i++) {
          c.fillStyle = 'rgba(' + (30 + (i * 7) % 40) + ',' + (26 + (i * 5) % 26) + ',18,' + (0.04 + (i % 7) * 0.012) + ')';
          c.beginPath(); c.arc((i * 53) % w, (i * 97) % h, 4 + (i % 9) * 3, 0, Math.PI * 2); c.fill();
        }
        var grad = c.createLinearGradient(0, h - 70, 0, h);
        grad.addColorStop(0, 'rgba(22,15,10,0)'); grad.addColorStop(1, 'rgba(22,15,10,0.6)');
        c.fillStyle = grad; c.fillRect(0, h - 70, w, 70);
      }, { repeat: [4, 1] });

      var floorTex = K.texLib.floorWood();
      var woodTex = K.texLib.wood();
      var paperTex = K.texLib.paper();
      var redPaperTex = K.texLib.redPaper();

      var wallMat = K.std(0xffffff, { map: wallTex, roughness: 0.94 });
      var floorMat = K.std(0xffffff, { map: floorTex, roughness: 0.95 });
      var woodMat = K.std(0xffffff, { map: woodTex, roughness: 0.86 });
      var darkWood = K.std(0x2a1d15, { map: woodTex, roughness: 0.85 });
      var paperMat = K.std(0xf0e6d2, { map: paperTex, roughness: 0.95, emissive: 0x1a140e, emissiveIntensity: 0.25 });
      var paperDim = K.std(0xd6c8ac, { map: paperTex, roughness: 0.95, emissive: 0x1a140e, emissiveIntensity: 0.18 });
      var redPaperMat = K.std(0xffffff, { map: redPaperTex, roughness: 0.88, emissive: 0x2a0504, emissiveIntensity: 0.35 });
      var bambooMat = K.std(0xc2a05c, { roughness: 0.8 });
      var brassMat = K.std(0xc9a24a, { metalness: 0.5, roughness: 0.45, emissive: 0x2a1c06, emissiveIntensity: 0.3 });
      var kaiFont = '"KaiTi","STKaiti",serif';

      /* ---------- 地面 ---------- */
      var floor = K.ground(12.4, 10.4, floorMat);
      W.add(floor);

      /* ---------- 墙体 / 梁 ---------- */
      function wallBox(w, h, d, x, y, z, mat) {
        var m = K.box(w, h, d, mat);
        m.position.set(x, y, z);
        W.add(m);
        return m;
      }
      wallBox(12.5, 2.6, 0.24, 0, 0, -5.0, wallMat);   // 北墙
      wallBox(0.24, 2.2, 10.2, -6.0, 0, 0, wallMat);   // 西墙
      wallBox(0.24, 2.2, 10.2, 6.0, 0, 0, wallMat);    // 东墙
      wallBox(12.5, 1.5, 0.24, 0, 0, 5.0, wallMat);    // 南墙（近侧略矮）
      var beam1 = K.box(12.2, 0.12, 0.14, darkWood); beam1.position.set(0, 2.12, -3.2); W.add(beam1);
      var beam2 = K.box(12.2, 0.12, 0.14, darkWood); beam2.position.set(0, 2.12, 1.1); W.add(beam2);

      /* ---------- 扎纸谱（北墙，卷轴） ---------- */
      var manualGroup = new T.Group();
      manualGroup.position.set(-1.45, 0.62, -4.86);
      var manualMat = K.std(0xffffff, {
        map: K.textTex('r3_manual', ['扎纸谱', '一 选纸', '二 扎骨', '三 糊纸', '四 彩绘', '五 点睛'], {
          w: 256, h: 384, bg: '#d8c9a4', color: '#3a1c12', fontSize: 38, lineHeight: 54,
          border: '#6a1a14', borderWidth: 6, paper: 'plain', font: kaiFont
        }),
        roughness: 0.95, emissive: 0x221808, emissiveIntensity: 0.45
      });
      var manualPlane = K.plane(1.15, 1.7, manualMat);
      manualPlane.position.set(0, 0, 0.04);
      manualGroup.add(manualPlane);
      var rodTop = K.cyl(0.035, 0.035, 1.26, darkWood, 8);
      rodTop.rotation.z = Math.PI / 2; rodTop.position.set(0.63, 1.7, 0.06); manualGroup.add(rodTop);
      var rodBot = K.cyl(0.035, 0.035, 1.26, darkWood, 8);
      rodBot.rotation.z = Math.PI / 2; rodBot.position.set(0.63, 0.0, 0.06); manualGroup.add(rodBot);
      W.add(manualGroup);
      ctx.reg('o_r3_manual', manualGroup, { offset: [0, 1.85, 0.4], radius: 2.3 });

      /* ---------- 工作台 + 五个工序料箱 + 暗格 ---------- */
      var benchGroup = new T.Group();
      benchGroup.position.set(-2.2, 0, -1.0);
      W.add(benchGroup);

      var benchTop = K.box(0.9, 0.08, 3.4, darkWood);
      benchTop.position.set(0, 0.8, 0); benchGroup.add(benchTop);
      var benchBody = K.box(0.8, 0.5, 3.3, woodMat);
      benchBody.position.set(0, 0.3, 0); benchGroup.add(benchBody);
      [-1.62, 1.62].forEach(function (z) {
        var panel = K.box(0.88, 0.3, 0.1, woodMat);
        panel.position.set(0, 0, z); benchGroup.add(panel);
      });

      var boxDefs = [
        { key: 'xuanzhi', label: '选纸' },
        { key: 'zhagu', label: '扎骨' },
        { key: 'huzhi', label: '糊纸' },
        { key: 'caihui', label: '彩绘' },
        { key: 'dianjing', label: '点睛' }
      ];
      var boxMatA = K.std(0x8a6a44, { map: woodTex, roughness: 0.85 });
      var boxMatB = K.std(0x6f5234, { map: woodTex, roughness: 0.85 });
      for (var bi = 0; bi < boxDefs.length; bi++) {
        var bz = -1.2 + bi * 0.6;
        var mbox = K.box(0.42, 0.26, 0.44, (bi % 2 === 0) ? boxMatA : boxMatB);
        mbox.position.set(0, 0.88, bz); benchGroup.add(mbox);
        var lmat = K.std(0xffffff, {
          map: K.textTex('r3_box_' + boxDefs[bi].key, boxDefs[bi].label, {
            w: 128, h: 72, bg: '#d8c9a4', color: '#3a1c12', fontSize: 40,
            border: '#7a1a14', borderWidth: 3, paper: 'plain', font: kaiFont
          }),
          roughness: 0.95, emissive: 0x1a1208, emissiveIntensity: 0.3
        });
        var lbl = K.plane(0.36, 0.2, lmat);
        lbl.rotation.x = -Math.PI / 2;
        lbl.position.set(0, 1.146, bz + 0.1);
        benchGroup.add(lbl);
      }

      // 暗格抽屉（解 p3_1 后弹出）
      var drawer = new T.Group();
      var drawerBox = K.box(0.34, 0.14, 0.5, woodMat);
      drawer.add(drawerBox);
      var drawerHandle = K.box(0.04, 0.05, 0.14, brassMat);
      drawerHandle.position.set(0.32, 0.05, 0);
      drawer.add(drawerHandle);
      drawer.position.set(0.22, 0.42, 0);
      benchGroup.add(drawer);
      var drawerGlow = K.plane(0.34, 0.36, K.basic(0xffcf7a, { transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide }));
      drawerGlow.rotation.y = Math.PI / 2;
      drawerGlow.position.set(0.405, 0.3, 0.0);
      drawerGlow.visible = false;
      benchGroup.add(drawerGlow);

      // 台面小油灯 + 唯一工作灯（第 3 盏点光源）
      var lampBase = K.cyl(0.05, 0.08, 0.16, darkWood, 8);
      lampBase.position.set(0.1, 0.88, 1.55); benchGroup.add(lampBase);
      var lampShade = K.cyl(0.11, 0.15, 0.14, K.std(0x3a2a1c, { roughness: 0.6, emissive: 0x5a3a14, emissiveIntensity: 0.5 }), 10);
      lampShade.position.set(0.1, 1.04, 1.55); benchGroup.add(lampShade);
      var lampLight = new T.PointLight(0xffc27a, 0.8, 5.0, 1.8);
      lampLight.position.set(-2.1, 1.5, 0.55);
      W.add(lampLight);

      ctx.reg('o_r3_bench', benchGroup, { offset: [0, 1.0, 0], radius: 2.7 });

      /* ---------- 纸新娘半成品（工作台旁，盖红盖头） ---------- */
      var brideGroup = K.effigy({ h: 1.62, eyes: false });
      brideGroup.position.set(0.5, 0, -1.2);
      W.add(brideGroup);
      var veilMat = K.std(0xffffff, { map: redPaperTex, roughness: 0.86, emissive: 0x3a0705, emissiveIntensity: 0.45 });
      var veil = K.cyl(0.115, 0.275, 0.44, veilMat, 12);
      veil.position.y = 1.06;
      brideGroup.add(veil);
      var veilTop = K.sphere(0.15, veilMat, 10);
      veilTop.scale.set(1, 0.55, 1);
      veilTop.position.y = 1.5;
      brideGroup.add(veilTop);
      // 会动的手指（r3_guard_moved 后）
      var handGroup = new T.Group();
      handGroup.position.set(0.32, 0.95, 0.03);
      var handPalm = K.sphere(0.05, paperMat, 8);
      handPalm.scale.set(1, 0.8, 0.8);
      handGroup.add(handPalm);
      var handFinger = K.cyl(0.013, 0.02, 0.17, paperMat, 6);
      handFinger.rotation.z = -1.25;
      handGroup.add(handFinger);
      var handFinger2 = K.cyl(0.011, 0.017, 0.12, paperMat, 6);
      handFinger2.rotation.z = -1.05;
      handFinger2.rotation.x = 0.25;
      handGroup.add(handFinger2);
      brideGroup.add(handGroup);
      ctx.reg('o_r3_bride', brideGroup, { offset: [0, 1.2, 0], radius: 2.2 });

      /* ---------- 把门纸人（祠堂门前） ---------- */
      var guardGroup = K.effigy({ h: 2.05, eyes: false });
      guardGroup.position.set(4.1, 0, -4.2);
      W.add(guardGroup);
      var guardEyes = new T.Group();
      var eyeMat = K.std(0xb3261e, { emissive: 0xc41a10, emissiveIntensity: 1.1 });
      var eyeL = K.sphere(0.028, eyeMat, 8);
      eyeL.position.set(-0.078, 1.49, 0.2);
      guardEyes.add(eyeL);
      var eyeR = K.sphere(0.028, eyeMat, 8);
      eyeR.position.set(0.078, 1.49, 0.2);
      guardEyes.add(eyeR);
      guardEyes.visible = false;
      guardGroup.add(guardEyes);
      ctx.reg('o_r3_guard', guardGroup, { offset: [0, 1.35, 0], radius: 2.3 });

      /* ---------- 纸扎夹道入口（东墙北段，纸人让开后显现） ---------- */
      var passageGroup = new T.Group();
      passageGroup.position.set(5.86, 0, -1.8);
      passageGroup.rotation.y = -Math.PI / 2;
      W.add(passageGroup);
      var pOpen = K.plane(0.86, 1.86, K.basic(0x060403));
      pOpen.position.set(0, 0.06, 0.02); passageGroup.add(pOpen);
      var pInner = K.plane(0.84, 1.7, K.basic(0xff5a32, { transparent: true, opacity: 0.14, depthWrite: false }));
      pInner.position.set(0, 0.1, 0.03); passageGroup.add(pInner);
      var pPostL = K.box(0.1, 2.0, 0.14, darkWood); pPostL.position.set(-0.5, 0, 0.07); passageGroup.add(pPostL);
      var pPostR = K.box(0.1, 2.0, 0.14, darkWood); pPostR.position.set(0.5, 0, 0.07); passageGroup.add(pPostR);
      var pLintel = K.box(1.22, 0.12, 0.16, darkWood); pLintel.position.set(0, 1.94, 0.07); passageGroup.add(pLintel);
      var stripLens = [1.38, 0.92, 1.5, 1.05, 1.3];
      for (var si = 0; si < 5; si++) {
        var cstrip = K.box(0.11, stripLens[si], 0.014, (si % 2 === 0) ? paperMat : paperDim);
        cstrip.position.set(-0.32 + si * 0.16, 2.0 - stripLens[si], 0.11);
        cstrip.rotation.z = (si - 2) * 0.02;
        passageGroup.add(cstrip);
      }
      var talisman = K.plane(0.1, 0.3, K.std(0xffffff, {
        map: K.textTex('r3_talisman', ['敕', '令'], { w: 48, h: 144, bg: '#b3261e', color: '#f0d27a', vertical: true, fontSize: 30, pad: 8, font: kaiFont }),
        roughness: 0.9, emissive: 0x2a0605, emissiveIntensity: 0.4
      }));
      talisman.position.set(0.07, 1.2, 0.125);
      passageGroup.add(talisman);
      ctx.reg('o_r3_passage', passageGroup, { anchor: [5.3, 1.2, -1.8], radius: 1.8 });

      /* ---------- 祠堂门（北墙，纸人让开后显现，夹道解开后裂开） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(3.4, 0, -4.88);
      W.add(doorGroup);
      var dPostL = K.box(0.14, 2.2, 0.18, darkWood); dPostL.position.set(-0.72, 0, 0.05); doorGroup.add(dPostL);
      var dPostR = K.box(0.14, 2.2, 0.18, darkWood); dPostR.position.set(0.72, 0, 0.05); doorGroup.add(dPostR);
      var dLintel = K.box(1.58, 0.18, 0.2, darkWood); dLintel.position.set(0, 2.2, 0.05); doorGroup.add(dLintel);
      var dRecess = K.plane(1.32, 2.2, K.basic(0x060403));
      dRecess.position.set(0, 0, -0.03); doorGroup.add(dRecess);
      var dGlow = K.plane(1.05, 2.0, K.basic(0xff3a1e, { transparent: true, opacity: 0.34, depthWrite: false }));
      dGlow.position.set(0, 0.08, 0.005);
      dGlow.visible = false;
      doorGroup.add(dGlow);
      var panelMat = K.std(0x5a3a26, { map: woodTex, roughness: 0.82 });
      var panelInsetMat = K.std(0x432a1a, { map: woodTex, roughness: 0.86 });
      var leftPivot = new T.Group();
      leftPivot.position.set(-0.63, 0, 0.04);
      var lPanel = K.box(0.62, 2.08, 0.08, panelMat); lPanel.position.set(0.31, 0.02, 0); leftPivot.add(lPanel);
      var lInset = K.box(0.42, 1.3, 0.03, panelInsetMat); lInset.position.set(0.31, 0.4, 0.055); leftPivot.add(lInset);
      doorGroup.add(leftPivot);
      var rightPivot = new T.Group();
      rightPivot.position.set(0.63, 0, 0.04);
      var rPanel = K.box(0.62, 2.08, 0.08, panelMat); rPanel.position.set(-0.31, 0.02, 0); rightPivot.add(rPanel);
      var rInset = K.box(0.42, 1.3, 0.03, panelInsetMat); rInset.position.set(-0.31, 0.4, 0.055); rightPivot.add(rInset);
      doorGroup.add(rightPivot);
      var bar = K.box(1.26, 0.12, 0.08, darkWood); bar.position.set(0, 1.05, 0.12); doorGroup.add(bar);
      var barBr1 = K.box(0.08, 0.2, 0.1, brassMat); barBr1.position.set(-0.42, 1.01, 0.1); doorGroup.add(barBr1);
      var barBr2 = K.box(0.08, 0.2, 0.1, brassMat); barBr2.position.set(0.42, 1.01, 0.1); doorGroup.add(barBr2);
      var fallenBar = K.box(1.2, 0.1, 0.1, darkWood);
      fallenBar.position.set(0.26, 0.02, 0.42);
      fallenBar.rotation.y = 0.38;
      fallenBar.visible = false;
      doorGroup.add(fallenBar);
      ctx.reg('o_r3_door', doorGroup, { offset: [0, 1.25, 0.27], radius: 2.0 });

      /* ---------- 北墙工具架 ---------- */
      var rack = new T.Group();
      rack.position.set(-3.9, 0, -4.74);
      W.add(rack);
      var rBoard = K.box(1.9, 1.4, 0.06, woodMat); rBoard.position.set(0, 0.62, 0.03); rack.add(rBoard);
      var rShelf1 = K.box(1.9, 0.05, 0.3, darkWood); rShelf1.position.set(0, 1.22, 0.16); rack.add(rShelf1);
      var rShelf2 = K.box(1.9, 0.05, 0.3, darkWood); rShelf2.position.set(0, 0.72, 0.16); rack.add(rShelf2);
      var jar1 = K.cyl(0.07, 0.09, 0.18, K.std(0x4a6a5a, { roughness: 0.5 }), 10); jar1.position.set(-0.7, 1.27, 0.16); rack.add(jar1);
      var jar2 = K.cyl(0.06, 0.08, 0.15, K.std(0x8f2a20, { roughness: 0.5 }), 10); jar2.position.set(-0.48, 1.27, 0.16); rack.add(jar2);
      for (var ri = 0; ri < 3; ri++) {
        var brush = K.cyl(0.012, 0.016, 0.36, (ri === 1) ? redPaperMat : darkWood, 5);
        brush.position.set(0.05 + ri * 0.08, 1.27, 0.16 + (ri % 2) * 0.05);
        brush.rotation.z = -0.25 - ri * 0.06;
        rack.add(brush);
      }
      var roll = K.cyl(0.05, 0.05, 0.54, paperMat, 10);
      roll.rotation.z = Math.PI / 2; roll.position.set(0.82, 0.82, 0.16); rack.add(roll);

      /* ---------- 西南角宣纸堆 ---------- */
      var stacks = new T.Group();
      stacks.position.set(-5.0, 0, 4.0);
      W.add(stacks);
      var stkDefs = [
        [0.1, 0.1, 0.82, 0.24, 0.62, 0.05, 0],
        [0.06, 0.08, 0.76, 0.2, 0.56, -0.08, 0.24],
        [-0.48, -0.3, 0.5, 0.2, 0.42, 0.2, 0],
        [-0.46, -0.28, 0.46, 0.17, 0.4, -0.12, 0.2],
        [0.42, -0.42, 0.38, 0.3, 0.38, 0.3, 0]
      ];
      for (var st = 0; st < stkDefs.length; st++) {
        var sd = stkDefs[st];
        var sm = K.box(sd[2], sd[3], sd[4], (st === 2) ? paperDim : paperMat);
        sm.position.set(sd[0], sd[6], sd[1]);
        sm.rotation.y = sd[5];
        stacks.add(sm);
      }
      var stRed = K.box(0.5, 0.02, 0.42, redPaperMat);
      stRed.position.set(0.12, 0.44, 0.1); stRed.rotation.y = 0.05; stacks.add(stRed);

      /* ---------- 竹篾捆 ---------- */
      function bundle(x, z, count) {
        var g = new T.Group();
        g.position.set(x, 0, z);
        for (var i = 0; i < count; i++) {
          var rod = K.cyl(0.026, 0.034, 1.7 + (i % 2) * 0.14, bambooMat, 6);
          rod.position.set((i - (count - 1) / 2) * 0.085, 0.02, ((i % 2) - 0.5) * 0.07);
          rod.rotation.z = -0.2 - i * 0.012;
          rod.rotation.x = (i % 2) * 0.04;
          g.add(rod);
        }
        W.add(g);
      }
      bundle(-5.55, -3.6, 4);
      bundle(-5.5, 2.75, 3);

      /* ---------- 半成品纸马（糊纸未竟） ---------- */
      var horse = new T.Group();
      horse.position.set(2.3, 0, 1.8);
      horse.rotation.y = -0.45;
      W.add(horse);
      var hBody = K.box(0.95, 0.42, 0.34, paperMat); hBody.position.set(0, 0.72, 0); horse.add(hBody);
      [[-0.34, -0.11], [-0.34, 0.11], [0.34, -0.11], [0.34, 0.11]].forEach(function (p) {
        var leg = K.box(0.07, 0.72, 0.07, paperMat);
        leg.position.set(p[0], 0, p[1]); horse.add(leg);
      });
      var hNeck = K.box(0.16, 0.5, 0.2, paperMat); hNeck.position.set(0.43, 1.06, 0); hNeck.rotation.z = -0.45; horse.add(hNeck);
      var hHead = K.box(0.32, 0.16, 0.16, paperMat); hHead.position.set(0.7, 1.42, 0); hHead.rotation.z = 0.2; horse.add(hHead);
      var hSaddle = K.box(0.38, 0.025, 0.36, redPaperMat); hSaddle.position.set(0, 1.14, 0); horse.add(hSaddle);
      var rodA = K.cyl(0.018, 0.018, 0.72, bambooMat, 5); rodA.position.set(-0.78, 0.98, 0.09); rodA.rotation.z = 1.2; horse.add(rodA);
      var rodB = K.cyl(0.018, 0.018, 0.62, bambooMat, 5); rodB.position.set(-0.78, 0.98, -0.09); rodB.rotation.z = 1.32; horse.add(rodB);
      var hShadow = K.blobShadow(1.5, 0.95, 0.3); horse.add(hShadow);

      /* ---------- 东墙颜料柜 ---------- */
      var cabinet = new T.Group();
      cabinet.position.set(5.5, 0, 2.9);
      W.add(cabinet);
      var cBody = K.box(0.75, 1.45, 1.7, woodMat); cabinet.add(cBody);
      var cTop = K.box(0.85, 0.06, 1.8, darkWood); cTop.position.y = 1.45; cabinet.add(cTop);
      var cabJarMats = [K.std(0x3f5a52, { roughness: 0.5 }), K.std(0x8a2a1e, { roughness: 0.5 }), K.std(0x2c2a3a, { roughness: 0.5 })];
      for (var ji = 0; ji < 3; ji++) {
        var jm = K.cyl(0.08, 0.1, 0.2, cabJarMats[ji], 10);
        jm.position.set(0, 1.51, -0.55 + ji * 0.55);
        cabinet.add(jm);
      }

      /* ---------- 灯笼（2 盏点光源） ---------- */
      var lan1 = K.lantern({ r: 0.22, cord: 0.6, light: true, intensity: 0.7 });
      lan1.position.set(-3.7, 1.7, 1.5);
      W.add(lan1);
      var lan2 = K.lantern({ r: 0.22, cord: 0.6, light: true, intensity: 0.6 });
      lan2.position.set(2.2, 1.7, -2.4);
      W.add(lan2);
      var lanLight1 = null, lanLight2 = null;
      lan1.traverse(function (o) { if (o.isPointLight) lanLight1 = o; });
      lan2.traverse(function (o) { if (o.isPointLight) lanLight2 = o; });

      /* ---------- 地面碎纸 ---------- */
      var scraps = new T.Group();
      var scrapPos = [[-3.6, 0.6, 0.4], [-1.1, 1.9, -0.7], [1.4, 0.3, 0.9], [3.5, 0.9, 0.2], [-0.7, -2.9, 1.1], [2.9, -1.3, -0.5]];
      for (var sc = 0; sc < scrapPos.length; sc++) {
        var sp = K.ground(0.3, 0.22, (sc % 2 === 0) ? paperMat : paperDim);
        sp.position.set(scrapPos[sc][0], 0.018, scrapPos[sc][1]);
        sp.rotation.y = scrapPos[sc][2];
        scraps.add(sp);
      }
      W.add(scraps);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var benchDone = !!(state.solved && state.solved.p3_1);
        drawer.position.x = benchDone ? 0.62 : 0.22;
        drawerGlow.visible = benchDone;

        var moved = !!(state.flags && state.flags.r3_guard_moved);
        guardGroup.position.set(moved ? 2.3 : 4.1, 0, moved ? -4.4 : -4.2);
        guardGroup.rotation.x = moved ? 0.5 : 0;   // 弯腰 ~29°
        guardGroup.rotation.z = moved ? 0.24 : 0;  // 侧身让开
        guardEyes.visible = moved;

        var passageDone = !!(state.flags && state.flags.r3_passage_done);
        leftPivot.rotation.y = passageDone ? -0.5 : 0;
        bar.visible = !passageDone;
        barBr1.visible = !passageDone;
        barBr2.visible = !passageDone;
        fallenBar.visible = passageDone;
        dGlow.visible = passageDone;
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        if (!state) return;
        lampLight.intensity = 0.78 + Math.sin(t * 5.3) * 0.06 + Math.sin(t * 11.7) * 0.03;
        if (lanLight1) lanLight1.intensity = 0.7 + Math.sin(t * 4.1) * 0.07 + Math.sin(t * 9.3) * 0.04;
        if (lanLight2) lanLight2.intensity = 0.6 + Math.sin(t * 3.7 + 1.3) * 0.06;
        if (state.flags && state.flags.r3_guard_moved) {
          handGroup.rotation.x = -0.15 + Math.sin(t * 2.3) * 0.28;
          handGroup.rotation.z = Math.sin(t * 1.7 + 0.6) * 0.22;
        } else {
          handGroup.rotation.x = 0;
          handGroup.rotation.z = 0;
        }
      });
    }
  };

  /* =====================================================================
   * SCENE B：r3_passage 纸扎夹道（单人分支）
   * ===================================================================== */
  SCENES.r3_passage = {
    bounds: { minX: -2.5, maxX: 2.5, minZ: -4, maxZ: 4 },
    spawn: { x: 0, z: 3.0, face: Math.PI },
    colliders: [
      { x: 0, z: -3.5, w: 1.6, d: 0.8 },       // 北端竹篾匣木架
      { x: -2.15, z: 1.4, w: 0.5, d: 2.5 },    // 西墙小纸人（四个）
      { x: -2.15, z: -1.75, w: 0.5, d: 1.5 },  // 西墙北段纸人
      { x: 2.15, z: 0.75, w: 0.5, d: 2.6 },    // 东墙南段纸人
      { x: 2.15, z: -2.2, w: 0.5, d: 0.9 },    // 东墙北端纸人
      { x: 2.15, z: -1.3, w: 0.5, d: 1.0 }     // 东墙边炭字木板
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;

      /* ---------- 贴图 / 材质 ---------- */
      var wallTex = K.tex('r3p_wall', 256, 256, function (c, w, h) {
        c.fillStyle = '#2e2620'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 140; i++) {
          var v = 24 + (i * 13) % 34;
          c.fillStyle = 'rgba(' + (v + 16) + ',' + (v + 8) + ',' + v + ',' + (0.12 + (i % 5) * 0.05) + ')';
          c.fillRect((i * 47) % w, (i * 89) % h, 3 + (i % 7) * 5, 2 + (i % 4) * 4);
        }
        for (var x = 0; x < w; x += 26) {
          c.fillStyle = 'rgba(0,0,0,0.24)'; c.fillRect(x, 0, 2, h);
        }
        c.strokeStyle = 'rgba(122,26,18,0.26)'; c.lineWidth = 5;
        for (var k = 0; k < 4; k++) {
          c.beginPath();
          c.moveTo((k * 71) % w, 34 + k * 46);
          c.lineTo(((k * 71) % w) + 90, 62 + k * 46);
          c.stroke();
        }
        var grad = c.createLinearGradient(0, h - 60, 0, h);
        grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.55)');
        c.fillStyle = grad; c.fillRect(0, h - 60, w, 60);
      }, { repeat: [3, 1] });

      var floorTex = K.texLib.floorStone();
      var woodTex = K.texLib.wood();
      var paperTex = K.texLib.paper();
      var redPaperTex = K.texLib.redPaper();

      var wallMat = K.std(0xffffff, { map: wallTex, roughness: 0.95 });
      var floorMat = K.std(0xc9c1b6, { map: floorTex, roughness: 0.96 });
      var woodMat = K.std(0xffffff, { map: woodTex, roughness: 0.86 });
      var darkWood = K.std(0x241811, { map: woodTex, roughness: 0.86 });
      var paperMat = K.std(0xeee3cd, { map: paperTex, roughness: 0.95, emissive: 0x1a140e, emissiveIntensity: 0.25 });
      var paperDim = K.std(0xcfc1a4, { map: paperTex, roughness: 0.95, emissive: 0x1a140e, emissiveIntensity: 0.18 });
      var redPaperMat = K.std(0xffffff, { map: redPaperTex, roughness: 0.88, emissive: 0x2a0504, emissiveIntensity: 0.35 });
      var bambooMat = K.std(0xbd9c58, { roughness: 0.8 });
      var kaiFont = '"KaiTi","STKaiti",serif';

      /* ---------- 地面 / 走廊墙体 ---------- */
      var floor = K.ground(5.0, 8.0, floorMat);
      W.add(floor);

      var mWest = K.box(0.24, 2.4, 8.2, wallMat); mWest.position.set(-2.5, 0, 0); W.add(mWest);
      var mEast = K.box(0.24, 2.4, 8.2, wallMat); mEast.position.set(2.5, 0, 0); W.add(mEast);
      var mNorth = K.box(5.2, 2.4, 0.24, wallMat); mNorth.position.set(0, 0, -4.0); W.add(mNorth);

      // 南端矮墙 + 门洞（近镜头矮墙避免遮挡玩家）
      var mSouthL = K.box(1.8, 1.5, 0.24, wallMat); mSouthL.position.set(-1.6, 0, 4.0); W.add(mSouthL);
      var mSouthR = K.box(1.8, 1.5, 0.24, wallMat); mSouthR.position.set(1.6, 0, 4.0); W.add(mSouthR);
      var mLintel = K.box(1.54, 0.35, 0.24, wallMat); mLintel.position.set(0, 1.5, 4.0); W.add(mLintel);
      var exPostL = K.box(0.1, 1.85, 0.32, darkWood); exPostL.position.set(-0.72, 0, 4.0); W.add(exPostL);
      var exPostR = K.box(0.1, 1.85, 0.32, darkWood); exPostR.position.set(0.72, 0, 4.0); W.add(exPostR);
      // 出口暖光（门洞后）
      var exGlow = K.plane(1.34, 1.5, K.basic(0xffb45a, { transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide }));
      exGlow.position.set(0, 0, 4.15); W.add(exGlow);
      var exitLight = new T.PointLight(0xffb060, 0.85, 5.0, 1.8);
      exitLight.position.set(0, 1.5, 3.2);
      W.add(exitLight);

      /* ---------- 头顶竹竿 ---------- */
      var poleZ = [-2.6, -1.2, 0.3, 1.7];
      for (var pi = 0; pi < poleZ.length; pi++) {
        var pole = K.cyl(0.03, 0.035, 5.0, bambooMat, 6);
        pole.rotation.z = Math.PI / 2;
        pole.position.set(2.5, 2.28 + (pi % 2) * 0.04, poleZ[pi]);
        W.add(pole);
      }

      /* ---------- 垂挂纸钱串 ---------- */
      var strips = [];
      function hangStrip(x, y, z, len) {
        var g = new T.Group();
        g.position.set(x, y, z);
        var s = K.box(0.09, len, 0.012, paperDim);
        s.position.y = -len;
        g.add(s);
        var band = K.box(0.1, 0.035, 0.02, redPaperMat);
        band.position.y = -len * 0.55;
        g.add(band);
        W.add(g);
        strips.push(g);
        return g;
      }
      hangStrip(-1.0, 2.28, -2.6, 0.42);
      hangStrip(-0.5, 2.28, -2.6, 0.55);
      hangStrip(0.3, 2.32, -1.2, 0.5);
      hangStrip(0.9, 2.32, -1.2, 0.38);
      hangStrip(-0.8, 2.28, 0.3, 0.46);
      hangStrip(0.5, 2.28, 0.3, 0.6);
      hangStrip(1.1, 2.32, 1.7, 0.44);
      hangStrip(-0.4, 2.32, 1.7, 0.36);

      /* ---------- 小纸人（沿两侧墙） ---------- */
      function miniEffigy(parent, x, z, ry, h) {
        var e = K.effigy({ h: h || 1.15, eyes: false, arms: false });
        e.position.set(x, 0, z);
        e.rotation.y = ry;
        parent.add(e);
        return e;
      }
      // 西墙北段（装饰）
      miniEffigy(W, -1.95, -2.2, Math.PI / 2, 1.12);
      miniEffigy(W, -1.95, -1.4, Math.PI / 2, 1.05);
      // 东墙（装饰）
      miniEffigy(W, 1.95, -2.2, -Math.PI / 2, 1.16);
      miniEffigy(W, 1.95, 0.2, -Math.PI / 2, 1.08);
      miniEffigy(W, 1.95, 1.0, -Math.PI / 2, 1.2);
      miniEffigy(W, 1.95, 1.8, -Math.PI / 2, 1.05);

      // 西墙一列四个（可调查：o_r3p_effigy）
      var effigyGroup = new T.Group();
      effigyGroup.position.set(-1.95, 0, 1.4);
      W.add(effigyGroup);
      var eZs = [-0.9, -0.3, 0.3, 0.9];
      var eHs = [1.05, 1.18, 1.1, 1.2];
      for (var ei = 0; ei < 4; ei++) {
        miniEffigy(effigyGroup, 0.06 * (ei % 2), eZs[ei], Math.PI / 2, eHs[ei]);
      }
      ctx.reg('o_r3p_effigy', effigyGroup, { offset: [0, 0.95, 0], radius: 2.1 });

      /* ---------- 炭字（东墙边斜靠的木板） ---------- */
      var wallGroup = new T.Group();
      wallGroup.position.set(2.16, 0, -1.32);
      wallGroup.rotation.y = -Math.PI / 2 + 0.62;
      var wBoard = K.box(0.74, 2.2, 0.05, darkWood);
      wBoard.position.set(0, 0, -0.03);
      wallGroup.add(wBoard);
      var wallText = K.plane(0.62, 2.05, K.std(0xffffff, {
        map: K.textTex('r3p_charcoal', '纸人点睛，认主归位。', {
          w: 128, h: 448, bg: '#1b1512', color: '#d8c08c',
          vertical: true, fontSize: 40, pad: 20, font: kaiFont
        }),
        roughness: 0.96, emissive: 0x3a2f18, emissiveIntensity: 0.55
      }));
      wallText.position.set(0, 0.07, 0.0);
      wallGroup.add(wallText);
      W.add(wallGroup);
      ctx.reg('o_r3p_wall', wallGroup, { anchor: [2.0, 2.45, -1.2], radius: 2.2 });

      /* ---------- 北端木架 + 竹篾匣 ---------- */
      var shelf = new T.Group();
      shelf.position.set(0, 0, -3.5);
      W.add(shelf);
      var shTop = K.box(1.3, 0.06, 0.56, darkWood); shTop.position.set(0, 0.5, 0); shelf.add(shTop);
      var shLegL = K.box(0.07, 0.5, 0.48, woodMat); shLegL.position.set(-0.55, 0, 0); shelf.add(shLegL);
      var shLegR = K.box(0.07, 0.5, 0.48, woodMat); shLegR.position.set(0.55, 0, 0); shelf.add(shLegR);

      var boxRoot = new T.Group();
      boxRoot.position.set(0, 0.56, -3.5);
      W.add(boxRoot);
      var bBody = K.box(0.5, 0.32, 0.36, K.std(0xa9844a, { roughness: 0.78 }));
      boxRoot.add(bBody);
      var lidPivot = new T.Group();
      lidPivot.position.set(0, 0.32, -0.18);
      var bLid = K.box(0.54, 0.06, 0.4, K.std(0x8f6d3c, { roughness: 0.8 }));
      bLid.position.set(0, 0, 0.18);
      lidPivot.add(bLid);
      boxRoot.add(lidPivot);
      var wraps = [];
      var wrapMat = K.std(0xd2b06a, { roughness: 0.78 });
      var wrapYs = [0.06, 0.15, 0.24];
      for (var wi = 0; wi < wrapYs.length; wi++) {
        var wrap = K.box(0.54, 0.028, 0.4, wrapMat);
        wrap.position.set(0, wrapYs[wi], 0);
        boxRoot.add(wrap);
        wraps.push(wrap);
      }
      var glint = K.sphere(0.05, K.std(0xd8dde2, { metalness: 0.7, roughness: 0.25, emissive: 0x555a60, emissiveIntensity: 0.5 }), 8);
      glint.position.set(0, 0.3, 0.02);
      glint.visible = false;
      boxRoot.add(glint);
      ctx.reg('o_r3p_box', boxRoot, { offset: [0, 0.34, 0], radius: 2.1 });

      /* ---------- 红灯笼（第 1 盏点光源，另 1 盏为出口暖光） ---------- */
      var lan = K.lantern({ r: 0.2, cord: 0.5, light: true, intensity: 0.95 });
      lan.position.set(-1.65, 1.72, -2.4);
      W.add(lan);
      var lanLight = null;
      lan.traverse(function (o) { if (o.isPointLight) lanLight = o; });

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var opened = !!(state.solved && state.solved.p3_3);
        for (var i = 0; i < wraps.length; i++) wraps[i].visible = !opened;
        lidPivot.rotation.x = opened ? -1.1 : 0;
        glint.visible = opened;
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        if (!state) return;
        if (lanLight) lanLight.intensity = 0.95 + Math.sin(t * 6.3) * 0.12 + Math.sin(t * 2.7) * 0.06;
        for (var i = 0; i < strips.length; i++) {
          strips[i].rotation.z = Math.sin(t * 1.15 + i * 0.9) * 0.055;
          strips[i].rotation.x = Math.sin(t * 0.8 + i * 1.7) * 0.03;
        }
      });
    }
  };
})(window);
