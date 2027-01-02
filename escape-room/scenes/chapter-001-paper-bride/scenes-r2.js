/**
 * scenes-r2.js — R2 东厢·新娘闺房 程序化场景
 * 注册到 window.ES_SCENES.r2；所有贴图由 canvas 现场绘制，无外部资源。
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  SCENES.r2 = {
    bounds: { minX: -5.5, maxX: 5.5, minZ: -4.5, maxZ: 4.5 },
    spawn: { x: 0, z: 3.4, face: Math.PI },
    colliders: [
      { x: -4.25, z: 0.35, w: 2.05, d: 2.5 },      // 架子床（红帐床）
      { x: 0.9, z: -4.06, w: 2.5, d: 0.68 },       // 梳妆台（妆奁 / 梳妆镜）
      { x: -3.35, z: -2.62, w: 3.3, d: 0.64 },     // 四季绣屏
      { x: 3.0, z: -2.8, w: 1.5, d: 0.95 },        // 绷架（绣架）
      { x: -3.85, z: 1.75, r: 0.3 },               // 床底木匣探出床尾的部分
      { x: 5.12, z: -2.3, w: 0.6, d: 1.56 },       // 窗下矮柜
      { x: 4.45, z: 3.8, r: 0.46 },                // 嫁衣架
      { x: -1.9, z: 4.08, w: 1.25, d: 0.55 }       // 南墙脚箱笼
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var PI = Math.PI;
      var WALL_H = 2.6;

      /* ---------- 共享贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorWood();
      var woodTex = K.texLib.wood();
      var redWoodTex = K.texLib.redWood();
      var redPaperTex = K.texLib.redPaper();

      var wallRedMat = K.std(0xffffff, { map: K.texLib.wallRedPaper(), roughness: 0.92 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var darkWood = K.std(0x2a1d15, { map: woodTex, roughness: 0.85 });
      var woodMat = K.std(0x6b4a30, { map: woodTex, roughness: 0.82 });
      var redWoodMat = K.std(0xffffff, { map: redWoodTex, roughness: 0.74 });
      var lacquerMat = K.std(0x7a1f18, { map: redWoodTex, roughness: 0.42, metalness: 0.08 });
      var redClothMat = K.std(0xffffff, { map: redPaperTex, roughness: 0.92, emissive: 0x200605, emissiveIntensity: 0.4 });
      var silkMat = K.std(0xd9c8a4, { roughness: 0.92 });
      var brassMat = K.std(0xc9a24a, { metalness: 0.6, roughness: 0.42, emissive: 0x2a1c06, emissiveIntensity: 0.3 });
      var goldMat = K.std(0xc9a24a, { metalness: 0.4, roughness: 0.55, emissive: 0x3a2a08, emissiveIntensity: 0.5 });
      var ropeMat = K.std(0xc0271e, { roughness: 0.68, emissive: 0x3a0605, emissiveIntensity: 0.45 });
      var silverMat = K.std(0xc8ccd0, { metalness: 0.7, roughness: 0.3 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(11.24, 9.24, K.std(0xffffff, { map: floorTex, roughness: 0.94 }));
      W.add(floor);
      var rug = K.ground(2.5, 2.9, K.std(0xffffff, {
        map: K.tex('r2_rug', 256, 256, function (c, w, h) {
          c.fillStyle = '#6e1a16'; c.fillRect(0, 0, w, h);
          c.strokeStyle = '#c9a24a'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
          c.strokeStyle = 'rgba(201,162,74,0.55)'; c.lineWidth = 2; c.strokeRect(24, 24, w - 48, h - 48);
          // 四角回纹
          c.fillStyle = 'rgba(201,162,74,0.55)';
          [[42, 42], [w - 42, 42], [42, h - 42], [w - 42, h - 42]].forEach(function (p) {
            c.beginPath(); c.moveTo(p[0], p[1] - 12); c.lineTo(p[0] + 12, p[1]); c.lineTo(p[0], p[1] + 12); c.lineTo(p[0] - 12, p[1]); c.closePath(); c.fill();
          });
          // 中央团花
          c.strokeStyle = '#c9a24a'; c.lineWidth = 4;
          c.beginPath(); c.arc(w / 2, h / 2, 66, 0, PI * 2); c.stroke();
          c.strokeStyle = 'rgba(201,162,74,0.5)'; c.lineWidth = 2;
          c.beginPath(); c.arc(w / 2, h / 2, 82, 0, PI * 2); c.stroke();
          c.fillStyle = '#e7c66a'; c.font = '700 84px "KaiTi","STKaiti",serif';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('囍', w / 2, h / 2 + 4);
          for (var di = 0; di < 8; di++) {
            var da = di * PI / 4;
            c.beginPath(); c.arc(w / 2 + Math.cos(da) * 112, h / 2 + Math.sin(da) * 112, 4, 0, PI * 2); c.fill();
          }
        }),
        roughness: 0.95
      }));
      rug.position.set(0.5, 0.008, 0.7);
      W.add(rug);

      /* ---------- 墙体 ---------- */
      var north = K.box(11.24, WALL_H, 0.24, wallRedMat);
      north.position.set(0, 0, -4.5);
      W.add(north);
      var west = K.box(0.24, 2.2, 9.24, wallRedMat);
      west.position.set(-5.5, 0, 0);
      W.add(west);
      var east = K.box(0.24, 2.2, 9.24, plasterMat);
      east.position.set(5.5, 0, 0);
      W.add(east);
      var south = K.box(11.24, 1.5, 0.24, plasterMat);
      south.position.set(0, 0, 4.5);
      W.add(south);

      // 墙裙 + 北墙顶梁
      var skirtN = K.box(11.24, 0.46, 0.05, darkWood);
      skirtN.position.set(0, 0, -4.36);
      W.add(skirtN);
      var skirtW = K.box(0.05, 0.46, 9.24, darkWood);
      skirtW.position.set(-5.36, 0, 0);
      W.add(skirtW);
      var skirtE = K.box(0.04, 0.46, 9.24, darkWood);
      skirtE.position.set(5.37, 0, 0);
      W.add(skirtE);
      var beamN = K.box(11.24, 0.12, 0.06, darkWood);
      beamN.position.set(0, 2.48, -4.36);
      W.add(beamN);

      /* ---------- 北墙装饰：对联 / 囍 / 绣屏匾 ---------- */
      function couplet(text, key) {
        return K.plane(0.34, 1.45, K.std(0xffffff, {
          map: K.textTex(key, text, { w: 128, h: 512, bg: '#9c1f19', color: '#f0d27a', vertical: true, fontSize: 84, pad: 20, border: '#c9a24a', borderWidth: 4 }),
          roughness: 0.85, emissive: 0x1c0806, emissiveIntensity: 0.4
        }));
      }
      var cl = couplet('一室红妆无人待', 'r2_couplet_l');
      cl.position.set(-0.78, 1.0, -4.36);
      W.add(cl);
      var cr = couplet('半幅嫁衣有泪痕', 'r2_couplet_r');
      cr.position.set(2.58, 1.0, -4.36);
      W.add(cr);

      var xi = K.plane(0.44, 0.44, K.std(0xffffff, {
        map: K.textTex('r2_xi', '囍', { w: 256, h: 256, bg: '#8f1b15', color: '#e7c66a', fontSize: 178, border: '#c9a24a', borderWidth: 8 }),
        roughness: 0.85, emissive: 0x260806, emissiveIntensity: 0.5
      }));
      xi.position.set(0.9, 2.0, -4.36);
      W.add(xi);

      var plaque = K.plane(1.5, 0.34, K.std(0xffffff, {
        map: K.textTex('r2_plaque', '四季绣屏', { w: 384, h: 96, bg: '#2c1a10', color: '#d9b15a', fontSize: 56, border: '#8a6a2a', borderWidth: 4 }),
        roughness: 0.85, emissive: 0x0c0604, emissiveIntensity: 0.4
      }));
      plaque.position.set(-3.2, 2.08, -4.36);
      W.add(plaque);

      /* ---------- 红灯笼（空间里仅有的两盏点光源） ---------- */
      var lan1 = K.lantern({ r: 0.26, cord: 0.9, light: true, intensity: 0.85 });
      lan1.position.set(-3.5, 2.25, 0.7);
      W.add(lan1);
      var lan2 = K.lantern({ r: 0.24, cord: 0.9, light: true, intensity: 0.75 });
      lan2.position.set(4.3, 2.12, 0.2);
      W.add(lan2);
      var lanLight1 = null, lanLight2 = null;
      lan1.traverse(function (o) { if (!lanLight1 && (o.isPointLight || o.type === 'PointLight')) lanLight1 = o; });
      lan2.traverse(function (o) { if (!lanLight2 && (o.isPointLight || o.type === 'PointLight')) lanLight2 = o; });

      /* ---------- o_r2_screens 四季绣屏（四扇折屏） ---------- */
      var screensRoot = new T.Group();
      screensRoot.position.set(-3.2, 0, -2.6);
      W.add(screensRoot);

      // 屏面自左向右故意打乱：秋桂 · 春桃 · 冬梅 · 夏荷
      var PLACE = [
        { key: 'qiu', text: '秋桂', ink: '#6a4510', accent: 0xc08a22 },
        { key: 'chun', text: '春桃', ink: '#7c1712', accent: 0xc74a6a },
        { key: 'dong', text: '冬梅', ink: '#5a1414', accent: 0x8a2b2b },
        { key: 'xia', text: '夏荷', ink: '#123c48', accent: 0x3f7f8c }
      ];
      var panelCenters = [-1.3476, -0.5427, 0.2622, 1.0671];
      var panelRots = [0.36, -0.36, 0.36, -0.36];
      var panelLean = [0.06, 0.09, 0.05, 0.08];
      var panelGroups = [], panelMats = [];

      for (var pi = 0; pi < 4; pi++) {
        var sp = PLACE[pi];
        var pg = new T.Group();
        pg.position.set(panelCenters[pi], 0, 0.1485);
        pg.rotation.y = panelRots[pi];
        pg.rotation.x = panelLean[pi];

        var pPl = K.box(0.86, 0.08, 0.34, darkWood);
        pPl.position.y = 0;
        pg.add(pPl);
        var pP = K.box(0.84, 1.94, 0.045, darkWood);
        pP.position.y = 0.08;
        pg.add(pP);
        var pL = K.box(0.06, 2.0, 0.08, redWoodMat);
        pL.position.set(-0.39, 0.06, 0.012);
        pg.add(pL);
        var pR = K.box(0.06, 2.0, 0.08, redWoodMat);
        pR.position.set(0.39, 0.06, 0.012);
        pg.add(pR);

        var pMat = K.std(0xffffff, {
          map: K.textTex('r2_screen_' + sp.key, sp.text, { w: 128, h: 352, bg: '#e9d9bb', color: sp.ink, vertical: true, fontSize: 92, pad: 22, border: '#8a6a2a', borderWidth: 5 }),
          roughness: 0.9, emissive: 0x8a3a18, emissiveIntensity: 0
        });
        panelMats.push(pMat);
        var pText = K.plane(0.6, 1.62, pMat);
        pText.position.set(0, 0.28, 0.024);
        pg.add(pText);

        var pBand = K.box(0.64, 0.08, 0.03, K.std(sp.accent, { roughness: 0.7, emissive: 0x1a0c06, emissiveIntensity: 0.3 }));
        pBand.position.set(0, 1.9, 0.03);
        pg.add(pBand);

        screensRoot.add(pg);
        panelGroups.push(pg);
      }
      var screensShadow = K.blobShadow(3.5, 0.95, 0.32);
      screensShadow.position.set(0.1, 0.012, 0.2);
      screensRoot.add(screensShadow);

      ctx.reg('o_r2_screens', screensRoot, { offset: [0, 1.15, 0], radius: 2.9 });

      /* ---------- o_r2_note 绷架与字条 ---------- */
      var noteRoot = new T.Group();
      noteRoot.position.set(3.0, 0, -2.8);
      W.add(noteRoot);

      [-0.62, 0.62].forEach(function (lx) {
        var post = K.box(0.09, 0.8, 0.09, darkWood);
        post.position.set(lx, 0, 0);
        noteRoot.add(post);
        var foot = K.box(0.14, 0.08, 0.94, darkWood);
        foot.position.set(lx, 0, 0);
        noteRoot.add(foot);
      });
      var nTop = K.box(1.56, 0.07, 0.76, redWoodMat);
      nTop.position.y = 0.8;
      noteRoot.add(nTop);
      var nApron = K.box(1.3, 0.12, 0.5, woodMat);
      nApron.position.y = 0.68;
      noteRoot.add(nApron);

      // 绣布：左半已绣并蒂莲，右半只勾了粉线（半幅嫁衣）
      var embTex = K.tex('r2_embroidery', 256, 256, function (c, w, h) {
        c.fillStyle = '#e3d3b4'; c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(120,95,60,0.12)'; c.lineWidth = 1;
        for (var gx = 0; gx < w; gx += 6) { c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, h); c.stroke(); }
        for (var gy = 0; gy < h; gy += 6) { c.beginPath(); c.moveTo(0, gy); c.lineTo(w, gy); c.stroke(); }
        // 已绣花
        c.fillStyle = '#a5231d';
        for (var k = 0; k < 5; k++) {
          var ang = k * PI * 2 / 5;
          c.beginPath(); c.ellipse(84 + Math.cos(ang) * 26, 92 + Math.sin(ang) * 26, 20, 12, ang, 0, PI * 2); c.fill();
        }
        c.fillStyle = '#d9b15a'; c.beginPath(); c.arc(84, 92, 12, 0, PI * 2); c.fill();
        // 枝干与半朵
        c.strokeStyle = '#7a2a18'; c.lineWidth = 5;
        c.beginPath(); c.moveTo(84, 120); c.quadraticCurveTo(70, 180, 96, 232); c.stroke();
        c.beginPath(); c.moveTo(84, 150); c.quadraticCurveTo(40, 160, 34, 196); c.stroke();
        c.fillStyle = '#b3261e';
        c.beginPath(); c.ellipse(38, 200, 16, 8, 0.6, 0, PI * 2); c.fill();
        c.fillStyle = '#5c7a3a';
        c.beginPath(); c.ellipse(120, 196, 20, 8, -0.5, 0, PI * 2); c.fill();
        // 未绣完的粉线
        c.strokeStyle = 'rgba(140,50,40,0.45)'; c.lineWidth = 2;
        c.beginPath(); c.ellipse(184, 112, 34, 22, 0.4, 0, PI * 2); c.stroke();
        c.beginPath(); c.ellipse(190, 180, 26, 16, -0.3, 0, PI * 2); c.stroke();
        c.beginPath(); c.moveTo(150, 60); c.quadraticCurveTo(190, 90, 176, 150); c.stroke();
        c.strokeStyle = '#9c8a66'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
      });
      var nSilk = K.box(1.34, 0.02, 0.62, K.std(0xffffff, { map: embTex, roughness: 0.92 }));
      nSilk.position.y = 0.87;
      noteRoot.add(nSilk);

      // 卷布轴
      var rlrA = K.cyl(0.045, 0.045, 1.36, darkWood, 10);
      rlrA.rotation.z = PI / 2;
      rlrA.position.set(0.68, 0.885, 0.34);
      noteRoot.add(rlrA);
      var rlrB = K.cyl(0.045, 0.045, 1.36, darkWood, 10);
      rlrB.rotation.z = PI / 2;
      rlrB.position.set(0.68, 0.885, -0.34);
      noteRoot.add(rlrB);

      // 压在图上的字条
      var noteMat = K.std(0xffffff, {
        map: K.textTex('r2_note', ['依时令而绣', '春启冬藏'], { w: 256, h: 168, bg: '#eadfc4', color: '#3a1c12', fontSize: 36, lineHeight: 52, border: '#9a8a6a', borderWidth: 4 }),
        roughness: 0.95, emissive: 0x1a140e, emissiveIntensity: 0.22
      });
      var notePlane = K.plane(0.56, 0.36, noteMat);
      notePlane.position.set(0.28, 0.895, 0.42);
      notePlane.rotation.x = -PI / 2;
      noteRoot.add(notePlane);

      // 绣架抽屉（解开四季绣屏后弹出，里面是银剪刀）
      var drawer = K.box(0.52, 0.12, 0.42, woodMat);
      drawer.position.set(0.38, 0.68, 0.05);
      noteRoot.add(drawer);
      var drawerFace = K.box(0.52, 0.14, 0.04, redWoodMat);
      drawerFace.position.set(0.38, 0.67, 0.27);
      noteRoot.add(drawerFace);
      var drawerKnob = K.sphere(0.03, brassMat, 8);
      drawerKnob.position.set(0.38, 0.74, 0.3);
      noteRoot.add(drawerKnob);
      var scissors = new T.Group();
      var scB1 = K.box(0.024, 0.012, 0.26, silverMat);
      scB1.position.set(-0.014, 0, 0);
      scB1.rotation.y = 0.16;
      scissors.add(scB1);
      var scB2 = K.box(0.024, 0.012, 0.26, silverMat);
      scB2.position.set(0.014, 0, 0);
      scB2.rotation.y = -0.16;
      scissors.add(scB2);
      scissors.position.set(0, 0.12, 0);
      scissors.visible = false;
      drawer.add(scissors);

      var noteShadow = K.blobShadow(2.0, 1.3, 0.32);
      noteRoot.add(noteShadow);

      ctx.reg('o_r2_note', noteRoot, { offset: [0, 1.05, 0], radius: 2.1 });

      /* ---------- 梳妆台（承托妆奁与梳妆镜） ---------- */
      var tableRoot = new T.Group();
      tableRoot.position.set(0.9, 0, -4.06);
      W.add(tableRoot);
      var dTop = K.box(2.5, 0.08, 0.66, redWoodMat);
      dTop.position.y = 0.82;
      tableRoot.add(dTop);
      var dApron = K.box(2.3, 0.14, 0.54, woodMat);
      dApron.position.y = 0.68;
      tableRoot.add(dApron);
      [[-1.16, -0.27], [1.16, -0.27], [-1.16, 0.27], [1.16, 0.27]].forEach(function (lp) {
        var leg = K.box(0.09, 0.68, 0.09, darkWood);
        leg.position.set(lp[0], 0, lp[1]);
        tableRoot.add(leg);
      });
      [-0.55, 0.55].forEach(function (dx) {
        var dr = K.box(0.95, 0.12, 0.03, redWoodMat);
        dr.position.set(dx, 0.69, 0.28);
        tableRoot.add(dr);
        var kn = K.sphere(0.028, brassMat, 8);
        kn.position.set(dx, 0.75, 0.305);
        tableRoot.add(kn);
      });
      var tableShadow = K.blobShadow(2.95, 1.05, 0.3);
      tableShadow.position.set(0, 0.012, 0.06);
      tableRoot.add(tableShadow);

      /* ---------- o_r2_box 妆奁（四位数字锁 0707） ---------- */
      var boxRoot = new T.Group();
      boxRoot.position.set(0.25, 0.9, -4.06);
      W.add(boxRoot);

      var bxBody = K.box(0.66, 0.24, 0.42, lacquerMat);
      boxRoot.add(bxBody);
      [-0.26, 0.26].forEach(function (sx) {
        var strap = K.box(0.05, 0.245, 0.03, brassMat);
        strap.position.set(sx, 0, 0.212);
        boxRoot.add(strap);
      });
      var bxInner = K.box(0.6, 0.03, 0.36, K.std(0x9c1f19, { roughness: 0.9, emissive: 0x2a0605, emissiveIntensity: 0.3 }));
      bxInner.position.y = 0.235;
      bxInner.visible = false;
      boxRoot.add(bxInner);

      var boxLid = new T.Group();
      boxLid.position.set(0, 0.24, -0.21);
      var bxLidMesh = K.box(0.68, 0.09, 0.44, lacquerMat);
      bxLidMesh.position.set(0, 0, 0.21);
      boxLid.add(bxLidMesh);
      var bxLidBand = K.box(0.7, 0.035, 0.09, brassMat);
      bxLidBand.position.set(0, 0.085, 0.21);
      boxLid.add(bxLidBand);
      boxRoot.add(boxLid);

      // 铜锁面与四个刻度盘
      var bxLock = K.box(0.42, 0.16, 0.035, brassMat);
      bxLock.position.set(0, 0.13, 0.222);
      boxRoot.add(bxLock);
      var dialMat = K.std(0x2a1c14, { metalness: 0.4, roughness: 0.55 });
      for (var di = 0; di < 4; di++) {
        var dial = K.cyl(0.034, 0.034, 0.045, dialMat, 10);
        dial.rotation.x = PI / 2;
        dial.position.set(-0.15 + di * 0.1, 0.21, 0.226);
        boxRoot.add(dial);
      }
      var boxShadow = K.blobShadow(0.95, 0.68, 0.26);
      boxRoot.add(boxShadow);

      ctx.reg('o_r2_box', boxRoot, { offset: [0, 0.34, 0], radius: 2.1 });

      /* ---------- o_r2_mirror 梳妆镜（蒙红布，p2_1 后滑落） ---------- */
      var mirrorRoot = new T.Group();
      mirrorRoot.position.set(1.62, 0.9, -4.08);
      W.add(mirrorRoot);

      var mBase = K.box(0.72, 0.05, 0.3, darkWood);
      mirrorRoot.add(mBase);
      var mPostL = K.box(0.06, 0.2, 0.06, darkWood);
      mPostL.position.set(-0.24, 0.05, 0);
      mirrorRoot.add(mPostL);
      var mPostR = K.box(0.06, 0.2, 0.06, darkWood);
      mPostR.position.set(0.24, 0.05, 0);
      mirrorRoot.add(mPostR);
      var mFrame = K.box(0.62, 0.8, 0.06, redWoodMat);
      mFrame.position.y = 0.2;
      mirrorRoot.add(mFrame);

      var mirrorGlassMat = K.std(0xffffff, {
        map: K.tex('r2_mirror_glass', 256, 340, function (c, w, h) {
          var g = c.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#2a343c'); g.addColorStop(0.55, '#1a2329'); g.addColorStop(1, '#0e1418');
          c.fillStyle = g; c.fillRect(0, 0, w, h);
          // 斜向反光
          c.save();
          c.globalAlpha = 0.08; c.fillStyle = '#ffffff';
          c.beginPath(); c.moveTo(20, 0); c.lineTo(90, 0); c.lineTo(200, h); c.lineTo(130, h); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(120, 0); c.lineTo(150, 0); c.lineTo(250, h); c.lineTo(220, h); c.closePath(); c.fill();
          c.restore();
          // 镜中虚影：穿嫁衣的纸人
          c.save();
          c.globalAlpha = 0.5;
          c.fillStyle = '#8e1f1a';
          c.beginPath(); c.moveTo(128, 150); c.lineTo(176, 330); c.lineTo(80, 330); c.closePath(); c.fill();
          c.fillStyle = '#a32620';
          c.fillRect(84, 140, 88, 34);
          c.fillStyle = '#e2d6bd';
          c.beginPath(); c.ellipse(128, 112, 23, 28, 0, 0, PI * 2); c.fill();
          c.fillStyle = '#15100e';
          c.beginPath(); c.ellipse(128, 92, 27, 16, 0, 0, PI * 2); c.fill();
          c.beginPath(); c.arc(152, 84, 11, 0, PI * 2); c.fill();
          c.fillStyle = '#7a1510';
          c.beginPath(); c.arc(119, 112, 3.2, 0, PI * 2); c.fill();
          c.beginPath(); c.arc(137, 112, 3.2, 0, PI * 2); c.fill();
          c.globalAlpha = 0.35; c.fillStyle = '#b3261e';
          c.beginPath(); c.moveTo(100, 86); c.lineTo(156, 86); c.lineTo(166, 150); c.lineTo(90, 150); c.closePath(); c.fill();
          c.restore();
          c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14);
        }),
        roughness: 0.18, metalness: 0.35, emissive: 0x1c2a33, emissiveIntensity: 0.25
      });
      var mGlass = K.plane(0.48, 0.64, mirrorGlassMat);
      mGlass.position.set(0, 0.28, 0.034);
      mirrorRoot.add(mGlass);

      // 蒙镜红布（两片：罩镜 + 前垂）
      var clothGroup = new T.Group();
      var clothA = K.box(0.7, 0.92, 0.1, redClothMat);
      clothA.position.y = 0.16;
      clothGroup.add(clothA);
      var clothB = K.box(0.74, 0.26, 0.04, redClothMat);
      clothB.position.set(0, 0, 0.055);
      clothGroup.add(clothB);
      mirrorRoot.add(clothGroup);

      var mirrorShadow = K.blobShadow(0.95, 0.62, 0.26);
      mirrorRoot.add(mirrorShadow);

      ctx.reg('o_r2_mirror', mirrorRoot, { offset: [0, 0.62, 0], radius: 2.0 });

      /* ---------- 架子床（红帐床，西北至西侧） ---------- */
      var bedRoot = new T.Group();
      bedRoot.position.set(-4.25, 0, 0.35);
      W.add(bedRoot);
      [[-0.98, -1.18], [0.98, -1.18], [-0.98, 1.18], [0.98, 1.18]].forEach(function (p) {
        var post = K.box(0.1, 2.08, 0.1, redWoodMat);
        post.position.set(p[0], 0, p[1]);
        bedRoot.add(post);
      });
      var bedPlatform = K.box(2.06, 0.16, 2.4, woodMat);
      bedPlatform.position.y = 0.42;
      bedRoot.add(bedPlatform);
      var mattress = K.box(1.86, 0.14, 2.2, silkMat);
      mattress.position.set(0, 0.58, -0.02);
      bedRoot.add(mattress);
      var quilt = K.box(1.72, 0.12, 1.3, redClothMat);
      quilt.position.set(0, 0.72, 0.42);
      bedRoot.add(quilt);
      var quiltBand = K.box(1.74, 0.04, 0.22, goldMat);
      quiltBand.position.set(0, 0.835, 0.82);
      bedRoot.add(quiltBand);
      var pillow = K.box(0.9, 0.16, 0.4, silkMat);
      pillow.position.set(0, 0.72, -0.82);
      bedRoot.add(pillow);
      var headboard = K.box(1.86, 1.0, 0.07, redWoodMat);
      headboard.position.set(0, 0.58, -1.17);
      bedRoot.add(headboard);
      var canopy = K.box(2.08, 0.08, 2.48, redClothMat);
      canopy.position.y = 2.08;
      bedRoot.add(canopy);
      // 床顶木框
      var canopyRailA = K.box(2.12, 0.07, 0.1, darkWood);
      canopyRailA.position.set(0, 2.14, -1.2);
      bedRoot.add(canopyRailA);
      var canopyRailB = K.box(2.12, 0.07, 0.1, darkWood);
      canopyRailB.position.set(0, 2.14, 1.2);
      bedRoot.add(canopyRailB);

      // 床楣（垂檐）——红底金线
      var valance = K.plane(2.0, 0.32, K.std(0xffffff, {
        map: K.tex('r2_valance', 512, 96, function (c, w, h) {
          c.fillStyle = '#8f1b15'; c.fillRect(0, 0, w, h);
          c.fillStyle = 'rgba(60,10,8,0.55)'; c.fillRect(0, 0, w, 10);
          c.strokeStyle = '#d9b15a'; c.lineWidth = 4;
          c.beginPath(); c.moveTo(0, 16); c.lineTo(w, 16); c.stroke();
          for (var i = 0; i < 8; i++) {
            c.beginPath(); c.arc(i * 64 + 32, 18, 30, 0, PI); c.stroke();
            c.fillStyle = 'rgba(217,177,90,0.85)';
            c.beginPath(); c.arc(i * 64 + 32, 46, 5, 0, PI * 2); c.fill();
          }
          c.fillStyle = '#e7c66a'; c.font = '700 34px "KaiTi","STKaiti",serif';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('囍', w / 2, 74);
        }),
        roughness: 0.9, emissive: 0x260806, emissiveIntensity: 0.4
      }));
      valance.position.set(0, 1.76, 1.215);
      bedRoot.add(valance);

      // 红帐：东侧两幅收拢 + 床尾两角
      var curtainSideA = K.box(0.05, 1.5, 0.46, redClothMat);
      curtainSideA.position.set(1.0, 0.56, -0.86);
      bedRoot.add(curtainSideA);
      var curtainSideB = K.box(0.05, 1.5, 0.42, redClothMat);
      curtainSideB.position.set(1.0, 0.56, 0.86);
      bedRoot.add(curtainSideB);
      var tieA = K.box(0.08, 0.06, 0.48, goldMat);
      tieA.position.set(1.0, 1.02, -0.86);
      bedRoot.add(tieA);
      var tieB = K.box(0.08, 0.06, 0.44, goldMat);
      tieB.position.set(1.0, 1.02, 0.86);
      bedRoot.add(tieB);
      var curtainFootL = K.box(0.34, 1.3, 0.04, redClothMat);
      curtainFootL.position.set(-0.78, 0.56, 1.22);
      bedRoot.add(curtainFootL);
      var curtainFootR = K.box(0.34, 1.3, 0.04, redClothMat);
      curtainFootR.position.set(0.78, 0.56, 1.22);
      bedRoot.add(curtainFootR);

      var bedShadow = K.blobShadow(2.7, 3.0, 0.36);
      bedRoot.add(bedShadow);

      /* ---------- o_r2_chest 床底木匣（红线缠裹，p2_3 剪开后滑出） ---------- */
      var CHEST_X = -3.85, CHEST_Z = 1.62;
      var chestRoot = new T.Group();
      chestRoot.position.set(CHEST_X, 0, CHEST_Z);
      W.add(chestRoot);

      var cBody = K.box(0.66, 0.26, 0.42, darkWood);
      chestRoot.add(cBody);
      var cTrim = K.box(0.7, 0.035, 0.46, brassMat);
      cTrim.position.y = 0.02;
      chestRoot.add(cTrim);
      var cLid = new T.Group();
      cLid.position.set(0, 0.26, -0.21);
      var cLidMesh = K.box(0.68, 0.085, 0.44, redWoodMat);
      cLidMesh.position.z = 0.21;
      cLid.add(cLidMesh);
      var cLidBand = K.box(0.7, 0.03, 0.07, brassMat);
      cLidBand.position.set(0, 0.085, 0.21);
      cLid.add(cLidBand);
      chestRoot.add(cLid);
      var cInner = K.box(0.6, 0.03, 0.36, K.std(0x9c1f19, { roughness: 0.9, emissive: 0x2a0605, emissiveIntensity: 0.3 }));
      cInner.position.y = 0.235;
      cInner.visible = false;
      chestRoot.add(cInner);

      var chestRope = new T.Group();
      [0.05, 0.14, 0.23].forEach(function (ry) {
        var wrap = K.box(0.7, 0.045, 0.46, ropeMat);
        wrap.position.y = ry;
        chestRope.add(wrap);
      });
      [-0.17, 0.17].forEach(function (rx) {
        var cross = K.box(0.05, 0.37, 0.46, ropeMat);
        cross.position.set(rx, 0, 0);
        chestRope.add(cross);
      });
      var cKnot = K.sphere(0.06, ropeMat, 8);
      cKnot.position.set(0, 0.375, 0.06);
      chestRope.add(cKnot);
      var cTail1 = K.box(0.035, 0.2, 0.035, ropeMat);
      cTail1.position.set(-0.04, 0.37, 0.22);
      cTail1.rotation.x = 0.9;
      chestRope.add(cTail1);
      var cTail2 = K.box(0.035, 0.2, 0.035, ropeMat);
      cTail2.position.set(0.05, 0.37, 0.22);
      cTail2.rotation.x = 0.7;
      chestRope.add(cTail2);
      chestRoot.add(chestRope);

      var chestShadow = K.blobShadow(0.95, 0.72, 0.34);
      chestRoot.add(chestShadow);

      ctx.reg('o_r2_chest', chestRoot, { offset: [0, 0.95, 0], radius: 2.1 });

      /* ---------- o_r2_window 窗花（东墙北段） ---------- */
      var winRoot = new T.Group();
      winRoot.position.set(5.36, 0, -2.3);
      winRoot.rotation.y = -PI / 2;
      W.add(winRoot);

      var wPaper = K.plane(1.64, 1.2, K.std(0xffffff, {
        map: K.tex('r2_window_cut', 512, 384, function (c, w, h) {
          c.fillStyle = '#ddcfae'; c.fillRect(0, 0, w, h);
          for (var i = 0; i < 160; i++) {
            c.fillStyle = 'rgba(120,95,60,' + (Math.random() * 0.08) + ')';
            c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 2);
          }
          // 剪纸红边与角花
          c.strokeStyle = '#a01c17'; c.lineWidth = 14; c.strokeRect(14, 14, w - 28, h - 28);
          c.lineWidth = 4; c.strokeRect(32, 32, w - 64, h - 64);
          c.fillStyle = '#a5231d';
          [[48, 48], [w - 48, 48], [48, h - 48], [w - 48, h - 48]].forEach(function (p) {
            c.beginPath(); c.arc(p[0], p[1], 13, 0, PI * 2); c.fill();
          });
          // 鸳鸯
          c.fillStyle = '#a5231d'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.font = '700 118px "KaiTi","STKaiti",serif';
          c.fillText('鸳', w / 2 - 74, 132);
          c.fillText('鸯', w / 2 + 74, 132);
          // 七朵莲花（绕在下方一排）
          function lotus(cx, cy, r) {
            c.fillStyle = '#a5231d';
            for (var a = -2; a <= 2; a++) {
              c.save();
              c.translate(cx + a * r * 0.55, cy - Math.abs(a) * 2);
              c.rotate(a * 0.36);
              c.beginPath(); c.ellipse(0, -r * 0.45, r * 0.3, r * 0.62, 0, 0, PI * 2); c.fill();
              c.restore();
            }
            c.fillStyle = '#ddcfae';
            c.beginPath(); c.arc(cx, cy - 2, r * 0.2, 0, PI * 2); c.fill();
            c.fillStyle = '#a01c17';
            c.beginPath(); c.ellipse(cx, cy + r * 0.72, r * 0.72, r * 0.2, 0, 0, PI * 2); c.fill();
          }
          for (var li = 0; li < 7; li++) {
            var lx = w / 2 + (li - 3) * 58;
            var ly = 304 - Math.abs(li - 3) * 9;
            lotus(lx, ly, 23);
          }
        }),
        roughness: 0.92, emissive: 0x4a3f2c, emissiveIntensity: 0.32
      }));
      wPaper.position.set(0, 0.86, 0.02);
      winRoot.add(wPaper);

      var wfL = K.box(0.1, 1.4, 0.14, darkWood);
      wfL.position.set(-0.9, 0.78, 0.02);
      winRoot.add(wfL);
      var wfR = K.box(0.1, 1.4, 0.14, darkWood);
      wfR.position.set(0.9, 0.78, 0.02);
      winRoot.add(wfR);
      var wfT = K.box(1.9, 0.12, 0.16, darkWood);
      wfT.position.set(0, 2.04, 0.02);
      winRoot.add(wfT);
      var wfB = K.box(2.0, 0.1, 0.24, darkWood);
      wfB.position.set(0, 0.76, 0.07);
      winRoot.add(wfB);

      // 窗棂
      var lat1 = K.box(0.035, 1.2, 0.04, darkWood);
      lat1.position.set(-0.42, 0.86, 0.05);
      winRoot.add(lat1);
      var lat2 = K.box(0.035, 1.2, 0.04, darkWood);
      lat2.position.set(0.42, 0.86, 0.05);
      winRoot.add(lat2);
      var lat3 = K.box(1.7, 0.035, 0.04, darkWood);
      lat3.position.set(0, 1.46, 0.05);
      winRoot.add(lat3);

      // 红帐帘 + 帘杆
      var wRod = K.cyl(0.028, 0.028, 2.7, darkWood, 8);
      wRod.rotation.z = PI / 2;
      wRod.position.set(1.35, 2.2, 0.12);
      winRoot.add(wRod);
      [-1.1, 1.1].forEach(function (cx) {
        var cur = K.box(0.32, 1.7, 0.05, redClothMat);
        cur.position.set(cx, 0.5, 0.1);
        winRoot.add(cur);
        var tie = K.box(0.34, 0.05, 0.08, goldMat);
        tie.position.set(cx, 1.12, 0.1);
        winRoot.add(tie);
      });

      // 窗台梅瓶
      var vase = K.cyl(0.055, 0.075, 0.2, K.std(0x4a6a72, { roughness: 0.4, metalness: 0.15 }), 10);
      vase.position.set(0.55, 0.86, 0.17);
      winRoot.add(vase);
      var br1 = K.cyl(0.012, 0.016, 0.5, darkWood, 5);
      br1.position.set(0.55, 1.04, 0.17);
      br1.rotation.z = -0.35;
      winRoot.add(br1);
      var br2 = K.cyl(0.01, 0.014, 0.42, darkWood, 5);
      br2.position.set(0.55, 1.04, 0.17);
      br2.rotation.z = 0.4;
      winRoot.add(br2);
      var bl1 = K.sphere(0.035, K.std(0xc23030, { roughness: 0.7, emissive: 0x3a0808, emissiveIntensity: 0.4 }), 8);
      bl1.position.set(0.71, 1.46, 0.18);
      winRoot.add(bl1);
      var bl2 = K.sphere(0.032, K.std(0xc23030, { roughness: 0.7, emissive: 0x3a0808, emissiveIntensity: 0.4 }), 8);
      bl2.position.set(0.4, 1.43, 0.18);
      winRoot.add(bl2);

      ctx.reg('o_r2_window', winRoot, { offset: [0, 1.55, 0], radius: 2.0 });

      /* ---------- 窗下矮柜 ---------- */
      var cabRoot = new T.Group();
      cabRoot.position.set(5.05, 0, -2.3);
      W.add(cabRoot);
      var cabBody = K.box(0.52, 0.62, 1.5, woodMat);
      cabRoot.add(cabBody);
      var cabTop = K.box(0.6, 0.05, 1.58, darkWood);
      cabTop.position.y = 0.62;
      cabRoot.add(cabTop);
      var cabSeam = K.box(0.02, 0.46, 0.02, darkWood);
      cabSeam.position.set(-0.265, 0.08, 0);
      cabRoot.add(cabSeam);
      var cabK1 = K.sphere(0.026, brassMat, 8);
      cabK1.position.set(-0.278, 0.36, 0.1);
      cabRoot.add(cabK1);
      var cabK2 = K.sphere(0.026, brassMat, 8);
      cabK2.position.set(-0.278, 0.36, -0.1);
      cabRoot.add(cabK2);
      var cabBasket = K.cyl(0.13, 0.11, 0.09, K.std(0x8a6a3a, { roughness: 0.9 }), 12);
      cabBasket.position.set(0, 0.67, 0.35);
      cabRoot.add(cabBasket);
      var cabShadow = K.blobShadow(0.95, 1.95, 0.3);
      cabRoot.add(cabShadow);

      /* ---------- o_r2_door 西厢门（东墙中段，红绳符缠绕） ---------- */
      var doorRoot = new T.Group();
      doorRoot.position.set(5.38, 0, 1.2);
      doorRoot.rotation.y = -PI / 2;
      W.add(doorRoot);

      var dFrameL = K.box(0.14, 2.1, 0.2, darkWood);
      dFrameL.position.set(-0.82, 0, 0.04);
      doorRoot.add(dFrameL);
      var dFrameR = K.box(0.14, 2.1, 0.2, darkWood);
      dFrameR.position.set(0.82, 0, 0.04);
      doorRoot.add(dFrameR);
      var dFrameT = K.box(1.78, 0.14, 0.2, darkWood);
      dFrameT.position.set(0, 2.06, 0.04);
      doorRoot.add(dFrameT);
      var dPanel = K.box(1.5, 2.06, 0.09, K.std(0x5a3a26, { map: woodTex, roughness: 0.8 }));
      doorRoot.add(dPanel);
      var dInsetA = K.box(1.0, 0.9, 0.03, K.std(0x432a1a, { map: woodTex, roughness: 0.85 }));
      dInsetA.position.set(0, 1.0, 0.055);
      doorRoot.add(dInsetA);
      var dInsetB = K.box(1.0, 0.62, 0.03, K.std(0x432a1a, { map: woodTex, roughness: 0.85 }));
      dInsetB.position.set(0, 0.2, 0.055);
      doorRoot.add(dInsetB);
      var dLock = K.box(0.18, 0.24, 0.08, brassMat);
      dLock.position.set(0.44, 0.95, 0.1);
      doorRoot.add(dLock);

      // 门缝渗出的纸灰
      var dAsh = K.plane(1.3, 0.16, K.std(0xffffff, {
        map: K.tex('r2_ash', 128, 32, function (c, w, h) {
          c.clearRect(0, 0, w, h);
          for (var i = 0; i < 28; i++) {
            var v = 140 + Math.floor(Math.random() * 70);
            c.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 10) + ',' + (0.2 + Math.random() * 0.4) + ')';
            c.beginPath();
            c.ellipse(Math.random() * w, h - Math.random() * 12, 4 + Math.random() * 14, 2 + Math.random() * 4, 0, 0, PI * 2);
            c.fill();
          }
        }),
        transparent: true, opacity: 0.92, roughness: 1, depthWrite: false
      }));
      dAsh.position.set(0, 0.02, 0.062);
      doorRoot.add(dAsh);

      // 红绳符（r2_door_open 后隐去）
      var doorRope = new T.Group();
      var dr1 = K.box(2.5, 0.05, 0.035, ropeMat);
      dr1.position.set(0, 1.05, 0.085);
      dr1.rotation.z = 0.68;
      doorRope.add(dr1);
      var dr2 = K.box(2.5, 0.05, 0.035, ropeMat);
      dr2.position.set(0, 1.05, 0.09);
      dr2.rotation.z = -0.68;
      doorRope.add(dr2);
      var dr3 = K.box(1.72, 0.05, 0.035, ropeMat);
      dr3.position.set(0, 0.42, 0.075);
      doorRope.add(dr3);
      var dr4 = K.box(1.72, 0.05, 0.035, ropeMat);
      dr4.position.set(0, 1.66, 0.075);
      doorRope.add(dr4);
      var dTalisman = K.plane(0.28, 0.5, K.std(0xffffff, {
        map: K.textTex('r2_talisman', '敕令封', { w: 96, h: 192, bg: '#d8b04a', color: '#9c1712', vertical: true, fontSize: 52, pad: 10, border: '#9c1712', borderWidth: 4 }),
        roughness: 0.9, emissive: 0x2a1c06, emissiveIntensity: 0.3
      }));
      dTalisman.position.set(0, 0.84, 0.115);
      doorRope.add(dTalisman);
      var dKnot = K.sphere(0.06, ropeMat, 8);
      dKnot.position.set(0, 1.84, 0.1);
      doorRope.add(dKnot);
      var dEnd1 = K.box(0.04, 0.26, 0.04, ropeMat);
      dEnd1.position.set(-0.05, 1.58, 0.115);
      dEnd1.rotation.z = 0.12;
      doorRope.add(dEnd1);
      var dEnd2 = K.box(0.04, 0.2, 0.04, ropeMat);
      dEnd2.position.set(0.06, 1.64, 0.115);
      dEnd2.rotation.z = -0.1;
      doorRope.add(dEnd2);
      doorRoot.add(doorRope);

      ctx.reg('o_r2_door', doorRoot, { offset: [0, 1.15, 0], radius: 2.0 });

      /* ---------- 嫁衣架（东南角，半绣嫁衣） ---------- */
      var rackRoot = new T.Group();
      rackRoot.position.set(4.45, 0, 3.8);
      W.add(rackRoot);
      [-0.42, 0.42].forEach(function (lx) {
        var rFoot = K.box(0.09, 0.07, 0.72, darkWood);
        rFoot.position.set(lx, 0, 0);
        rackRoot.add(rFoot);
        var rUp = K.box(0.07, 1.72, 0.07, darkWood);
        rUp.position.set(lx, 0, 0);
        rackRoot.add(rUp);
      });
      var rBar = K.cyl(0.035, 0.035, 1.0, darkWood, 8);
      rBar.rotation.z = PI / 2;
      rBar.position.set(0.5, 1.66, 0);
      rackRoot.add(rBar);
      var dressBody = K.cyl(0.15, 0.38, 1.0, redClothMat, 12);
      dressBody.position.set(0, 0.62, 0);
      rackRoot.add(dressBody);
      var sleeveL = K.box(0.44, 0.14, 0.09, redClothMat);
      sleeveL.position.set(-0.14, 1.5, 0);
      sleeveL.rotation.z = 2.55;
      rackRoot.add(sleeveL);
      var sleeveR = K.box(0.44, 0.14, 0.09, redClothMat);
      sleeveR.position.set(0.14, 1.5, 0);
      sleeveR.rotation.z = -2.55;
      rackRoot.add(sleeveR);
      var dressCollar = K.box(0.24, 0.07, 0.2, goldMat);
      dressCollar.position.set(0, 1.56, 0);
      rackRoot.add(dressCollar);
      var dressPanel = K.plane(0.34, 0.6, K.std(0xffffff, {
        map: K.tex('r2_dress_emb', 128, 224, function (c, w, h) {
          c.fillStyle = '#9c1f19'; c.fillRect(0, 0, w, h);
          c.strokeStyle = '#e7c66a'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
          c.fillStyle = '#e7c66a';
          for (var k = 0; k < 6; k++) {
            var a = k * PI / 3;
            c.beginPath(); c.ellipse(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18, 13, 7, a, 0, PI * 2); c.fill();
          }
          c.fillStyle = '#d9b15a'; c.beginPath(); c.arc(64, 64, 9, 0, PI * 2); c.fill();
          c.strokeStyle = 'rgba(231,198,106,0.8)'; c.lineWidth = 3;
          c.beginPath(); c.moveTo(22, 112); c.quadraticCurveTo(44, 96, 64, 112); c.quadraticCurveTo(84, 128, 106, 112); c.stroke();
          c.beginPath(); c.moveTo(22, 132); c.quadraticCurveTo(44, 116, 64, 132); c.quadraticCurveTo(84, 148, 106, 132); c.stroke();
          c.strokeStyle = 'rgba(231,198,106,0.35)'; c.setLineDash([6, 5]); c.lineWidth = 2;
          c.beginPath(); c.ellipse(64, 178, 30, 22, 0, 0, PI * 2); c.stroke();
          c.beginPath(); c.moveTo(64, 156); c.lineTo(64, 206); c.stroke();
          c.setLineDash([]);
        }),
        roughness: 0.9, emissive: 0x2a1206, emissiveIntensity: 0.3
      }));
      dressPanel.position.set(0, 0.72, 0.365);
      dressPanel.rotation.x = -0.226;
      rackRoot.add(dressPanel);
      var rackShadow = K.blobShadow(1.3, 0.95, 0.3);
      rackRoot.add(rackShadow);

      /* ---------- 南墙脚箱笼 ---------- */
      var trunkRoot = new T.Group();
      trunkRoot.position.set(-1.9, 0, 4.08);
      W.add(trunkRoot);
      var tBody = K.box(1.25, 0.5, 0.5, woodMat);
      trunkRoot.add(tBody);
      var tLid = K.box(1.3, 0.12, 0.55, redWoodMat);
      tLid.position.y = 0.5;
      trunkRoot.add(tLid);
      var tBand1 = K.box(0.07, 0.63, 0.56, darkWood);
      tBand1.position.set(-0.38, 0, 0);
      trunkRoot.add(tBand1);
      var tBand2 = K.box(0.07, 0.63, 0.56, darkWood);
      tBand2.position.set(0.38, 0, 0);
      trunkRoot.add(tBand2);
      var trunkShadow = K.blobShadow(1.55, 0.82, 0.3);
      trunkRoot.add(trunkShadow);

      /* ---------- 状态钩子 ---------- */
      var targets = { screen: 0, cloth: 0, box: 0, chest: 0 };
      var screenK = 0, clothK = 0, boxK = 0, chestK = 0;

      ctx.hook(function (state) {
        if (!state) return;
        var solved = state.solved || {};
        var flags = state.flags || {};
        var s1 = !!solved.p2_1, s2 = !!solved.p2_2, s3 = !!solved.p2_3;
        targets.screen = s1 ? 1 : 0;
        targets.cloth = s1 ? 1 : 0;
        targets.box = s2 ? 1 : 0;
        targets.chest = s3 ? 1 : 0;

        mGlass.visible = s1;
        mirrorGlassMat.emissiveIntensity = s1 ? 0.5 : 0.25;
        scissors.visible = s1;
        bxInner.visible = s2;
        cInner.visible = s3;
        chestRope.visible = !s3;
        doorRope.visible = !flags.r2_door_open;
      });

      /* ---------- 逐帧动画 ---------- */
      function approach(cur, target, dt, speed) {
        return cur + (target - cur) * Math.min(1, dt * speed);
      }

      ctx.anim(function (dt, t) {
        screenK = approach(screenK, targets.screen, dt, 3.0);
        clothK = approach(clothK, targets.cloth, dt, 2.6);
        boxK = approach(boxK, targets.box, dt, 5.0);
        chestK = approach(chestK, targets.chest, dt, 4.0);

        // 绣屏：解开后四扇立正、绣面泛光
        for (var i = 0; i < panelGroups.length; i++) {
          panelGroups[i].rotation.x = panelLean[i] * (1 - screenK);
          panelMats[i].emissiveIntensity = screenK * (0.42 + Math.sin(t * 2.4 + i * 1.3) * 0.1);
        }
        // 镜上红布滑落
        clothGroup.position.y = -1.04 * clothK;
        clothGroup.visible = clothK < 0.96;
        // 妆奁开盖
        boxLid.rotation.x = -1.1 * boxK;
        // 绣架抽屉弹出
        drawer.position.z = 0.05 + 0.34 * screenK;
        drawerFace.position.z = 0.27 + 0.34 * screenK;
        drawerKnob.position.z = 0.3 + 0.34 * screenK;
        // 床底木匣滑出、开盖
        chestRoot.position.x = CHEST_X + 0.44 * chestK;
        chestRoot.position.z = CHEST_Z + 0.5 * chestK;
        cLid.rotation.x = -1.05 * chestK;
        // 灯笼轻微呼吸
        if (lanLight1) lanLight1.intensity = 0.84 + Math.sin(t * 2.1) * 0.08 + Math.sin(t * 5.7) * 0.03;
        if (lanLight2) lanLight2.intensity = 0.74 + Math.sin(t * 1.7 + 1) * 0.07 + Math.sin(t * 6.3) * 0.03;
      });
    }
  };
})(window);
