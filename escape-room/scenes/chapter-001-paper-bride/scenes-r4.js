/**
 * scenes-r4.js — R4 祠堂·佛堂 程序化场景
 * 注册到 window.ES_SCENES.r4；纯程序化贴图与几何，无外部资源。
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  SCENES.r4 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 3.9, face: Math.PI },
    colliders: [
      { x: 0, z: -4.3, w: 4.0, d: 1.15 },      // 牌位供桌
      { x: -3.6, z: -4.55, w: 1.2, d: 0.75 },  // 族谱小案
      { x: 5.8, z: 0.2, w: 0.72, d: 3.3 },     // 七灯长案（东墙）
      { x: -2.55, z: -2.4, r: 0.32 },          // 西柱
      { x: 2.55, z: -2.4, r: 0.32 },           // 东柱
      { x: 5.2, z: -5.13, w: 2.0, d: 0.66 },   // 神龛 / 暗门（北墙东段）
      { x: -6.04, z: 2.9, w: 0.7, d: 3.0 },    // 西墙牌位架
      { x: 6.04, z: 3.7, w: 0.7, d: 2.6 },     // 东墙牌位架
      { x: -2.8, z: 4.95, w: 1.4, d: 0.6 },    // 南侧长凳（西）
      { x: 2.8, z: 4.95, w: 1.4, d: 0.6 }      // 南侧长凳（东）
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var PI = Math.PI;
      var WALL_H = 2.6, SIDE_H = 2.2, SOUTH_H = 1.5;
      var FONT = '"KaiTi","STKaiti","SimSun",serif';

      /* ================= 贴图（r4_ 前缀） ================= */

      // 族谱单页：竖排、从右往左
      var ledgerTex = K.tex('r4_ledger_page', 512, 384, function (c, w, h) {
        c.fillStyle = '#d3c196';
        c.fillRect(0, 0, w, h);
        for (var i = 0; i < 260; i++) {
          c.fillStyle = 'rgba(110,80,40,' + (Math.random() * 0.09) + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1);
        }
        c.strokeStyle = '#7a1a14';
        c.lineWidth = 8;
        c.strokeRect(6, 6, w - 12, h - 12);
        var cols = ['牌位左起', '启山公', '承德公', '柳氏', '承业公', '承宗'];
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        for (var k = 0; k < cols.length; k++) {
          var x = w - 44 - k * 72;
          if (k > 0) {
            c.strokeStyle = 'rgba(140,40,30,0.5)';
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(x - 36, 18);
            c.lineTo(x - 36, h - 18);
            c.stroke();
          }
          var chars = cols[k].split('');
          var step = (h - 60) / chars.length;
          c.font = '700 ' + (k === 0 ? 44 : 50) + 'px ' + FONT;
          c.fillStyle = k === 0 ? '#8c1c14' : '#2a1a12';
          for (var j = 0; j < chars.length; j++) c.fillText(chars[j], x, 30 + step * (j + 0.5));
        }
        c.fillStyle = '#a5231d';
        c.fillRect(14, h - 70, 48, 48);
        c.fillStyle = '#f0d9a0';
        c.font = '700 34px ' + FONT;
        c.fillText('谱', 38, h - 45);
      });

      // 木牌：竖排两列，右列先读
      var ruleTex = K.tex('r4_rule_plaque', 512, 640, function (c, w, h) {
        c.fillStyle = '#2b1a10';
        c.fillRect(0, 0, w, h);
        for (var i = 0; i < 64; i++) {
          c.strokeStyle = 'rgba(0,0,0,' + (0.08 + Math.random() * 0.22) + ')';
          c.lineWidth = 1 + Math.random() * 2;
          var y = Math.random() * h;
          c.beginPath();
          c.moveTo(0, y);
          c.bezierCurveTo(w * 0.3, y + 8, w * 0.7, y - 8, w, y);
          c.stroke();
        }
        c.strokeStyle = '#8a6a2a';
        c.lineWidth = 12;
        c.strokeRect(10, 10, w - 20, h - 20);
        c.strokeStyle = 'rgba(201,162,74,0.55)';
        c.lineWidth = 3;
        c.strokeRect(26, 26, w - 52, h - 52);
        var cols = ['三魂灯亮则续命术成', '三魂尽灭则术破'];
        var xs = [w * 0.68, w * 0.32];
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        for (var k = 0; k < cols.length; k++) {
          var chars = cols[k].split('');
          var step = (h - 110) / chars.length;
          c.font = '700 ' + Math.min(52, Math.floor(step * 0.9)) + 'px ' + FONT;
          for (var j = 0; j < chars.length; j++) {
            var cy = 60 + step * (j + 0.5);
            c.fillStyle = 'rgba(0,0,0,0.6)';
            c.fillText(chars[j], xs[k] + 3, cy + 3);
            c.fillStyle = '#e2bd68';
            c.fillText(chars[j], xs[k], cy);
          }
        }
      });

      // 供桌桌围
      var clothTex = K.tex('r4_altar_cloth', 256, 128, function (c, w, h) {
        c.fillStyle = '#7d1a15';
        c.fillRect(0, 0, w, h);
        for (var i = 0; i < 120; i++) {
          c.fillStyle = 'rgba(190,60,40,' + (Math.random() * 0.12) + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 4);
        }
        c.strokeStyle = '#c9a24a';
        c.lineWidth = 6;
        c.strokeRect(5, 5, w - 10, h - 10);
        c.strokeStyle = 'rgba(201,162,74,0.5)';
        c.lineWidth = 2;
        c.strokeRect(16, 16, w - 32, h - 32);
        c.font = '700 82px ' + FONT;
        c.fillStyle = '#e2bd68';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('卢', w / 2, h / 2 + 4);
      });

      // 北墙堂匾：卢氏宗祠
      var hallTex = K.tex('r4_hall_plaque', 512, 144, function (c, w, h) {
        c.fillStyle = '#1c110b';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#8a6a2a';
        c.lineWidth = 8;
        c.strokeRect(6, 6, w - 12, h - 12);
        c.font = '700 100px ' + FONT;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        var chars = '卢氏宗祠'.split('');
        for (var i = 0; i < chars.length; i++) {
          c.fillStyle = 'rgba(0,0,0,0.6)';
          c.fillText(chars[i], 74 + i * 124, h / 2 + 10);
          c.fillStyle = '#e2bd68';
          c.fillText(chars[i], 70 + i * 124, h / 2 + 6);
        }
      });

      // 侧墙架上小牌位（抽象金字）
      var miniTabletTex = K.tex('r4_mini_tablet', 64, 128, function (c, w, h) {
        c.fillStyle = '#3a2418';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#8a6a2a';
        c.lineWidth = 4;
        c.strokeRect(4, 4, w - 8, h - 8);
        c.fillStyle = '#c9a25a';
        for (var j = 0; j < 4; j++) c.fillRect(w / 2 - 8, 22 + j * 24, 16, 13);
      });

      var dianTex = K.textTex('r4_dian_banner', '奠', { w: 128, h: 256, bg: '#d6cfbe', color: '#1c1512', vertical: true, fontSize: 110, pad: 30, border: '#3a2a22', borderWidth: 4, font: FONT });
      var nameplateTex = K.textTex('r4_nameplate', '卢门苏氏阿绫之位', { w: 160, h: 416, bg: '#3a1a12', color: '#e8c56a', vertical: true, fontSize: 46, pad: 14, border: '#a37a30', borderWidth: 6, font: FONT });
      var shrineTabletTex = K.textTex('r4_shrine_tablet', '卢氏先祖之位', { w: 96, h: 256, bg: '#2c1a10', color: '#d9b15a', vertical: true, fontSize: 34, pad: 8, border: '#8a6a2a', borderWidth: 3, font: FONT });
      var tagSoulTex = K.textTex('r4_lamp_tag_soul', '三魂灯', { w: 192, h: 72, bg: '#5a1410', color: '#e8c56a', fontSize: 50, border: '#c9a24a', borderWidth: 3, font: FONT });
      var tagPowerTex = K.textTex('r4_lamp_tag_power', '七魄灯', { w: 192, h: 72, bg: '#2f3a2a', color: '#e8c56a', fontSize: 50, border: '#c9a24a', borderWidth: 3, font: FONT });

      /* ================= 材质 ================= */
      var floorMat = K.std(0xffffff, { map: K.texLib.floorStone(), roughness: 0.95 });
      var plasterMat = K.std(0x9a8c7a, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var darkWood = K.std(0x2a1d15, { map: K.texLib.wood(), roughness: 0.85 });
      var woodPanel = K.std(0xffffff, { map: K.texLib.wallDarkWood(), roughness: 0.9 });
      var redLacquer = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.72 });
      var brass = K.std(0xc9a24a, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1c06, emissiveIntensity: 0.35 });
      var ironDark = K.std(0x2c2420, { roughness: 0.85 });
      var miniTabletMat = K.std(0xffffff, { map: miniTabletTex, roughness: 0.82, emissive: 0x1c1206, emissiveIntensity: 0.4 });

      /* ================= 地面 / 墙体 ================= */
      W.add(K.ground(13, 11, floorMat));
      var runner = K.ground(1.7, 8.6, K.std(0xe0d4d0, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      runner.position.set(0, 0.014, 0.9);
      W.add(runner);

      var northWall = K.box(13.3, WALL_H, 0.24, plasterMat);
      northWall.position.set(0, 0, -5.5);
      W.add(northWall);
      var northSkirt = K.box(13.3, 0.9, 0.3, darkWood);
      northSkirt.position.set(0, 0, -5.4);
      W.add(northSkirt);
      var northBeam = K.box(13.3, 0.24, 0.34, darkWood);
      northBeam.position.set(0, WALL_H - 0.24, -5.38);
      W.add(northBeam);

      var westWall = K.box(0.24, SIDE_H, 11.3, woodPanel);
      westWall.position.set(-6.5, 0, 0);
      W.add(westWall);
      var eastWall = K.box(0.24, SIDE_H, 11.3, woodPanel);
      eastWall.position.set(6.5, 0, 0);
      W.add(eastWall);
      var southWall = K.box(13.3, SOUTH_H, 0.24, plasterMat);
      southWall.position.set(0, 0, 5.5);
      W.add(southWall);

      /* ================= 北墙装饰：堂匾 / 挽联 / 奠字白幔 ================= */
      var hallPlaque = K.box(2.1, 0.62, 0.08, darkWood);
      hallPlaque.position.set(0, 1.95, -5.36);
      W.add(hallPlaque);
      var hallPlaqueFace = K.plane(1.94, 0.52, K.std(0xffffff, { map: hallTex, roughness: 0.8, emissive: 0x1a1006, emissiveIntensity: 0.45 }));
      hallPlaqueFace.position.set(0, 2.0, -5.31);
      W.add(hallPlaqueFace);

      var cpl = K.couplet('纸灰飞作白蝴蝶', { w: 0.34, h: 1.55, bg: '#d6cfbe', color: '#1c1512' });
      cpl.position.set(-2.42, 0.95, -5.34);
      W.add(cpl);
      var cpr = K.couplet('泪血染成红杜鹃', { w: 0.34, h: 1.55, bg: '#d6cfbe', color: '#1c1512' });
      cpr.position.set(2.42, 0.95, -5.34);
      W.add(cpr);

      var dianBanner = K.plane(0.78, 1.0, K.std(0xffffff, { map: dianTex, roughness: 0.95 }));
      dianBanner.position.set(-4.6, 1.12, -5.34);
      W.add(dianBanner);
      var dianRod = K.box(0.94, 0.05, 0.06, darkWood);
      dianRod.position.set(-4.6, 2.12, -5.34);
      W.add(dianRod);

      /* ================= 梁柱 ================= */
      function pillar(x, z) {
        var p = K.cyl(0.2, 0.22, 2.5, redLacquer, 12);
        p.position.set(x, 0, z);
        W.add(p);
        var base = K.cyl(0.28, 0.32, 0.2, ironDark, 12);
        base.position.set(x, 0, z);
        W.add(base);
        var ring = K.cyl(0.225, 0.225, 0.07, brass, 12);
        ring.position.set(x, 1.85, z);
        W.add(ring);
      }
      pillar(-2.55, -2.4);
      pillar(2.55, -2.4);

      /* ================= 灯笼（2 红带光 + 2 白） ================= */
      function redLantern(x, y, z, intensity) {
        var l = K.lantern({ r: 0.24, cord: 0.9, light: false });
        l.position.set(x, y, z);
        W.add(l);
        var pl = new T.PointLight(0xff6a4a, intensity, 8.5, 1.8);
        pl.position.set(0, 0.2, 0);
        l.add(pl);
        return pl;
      }
      var lanLightA = redLantern(-1.85, 2.2, -3.6, 0.55);
      var lanLightB = redLantern(1.85, 2.2, -3.6, 0.5);

      function whiteLantern(x, y, z) {
        var g = new T.Group();
        g.position.set(x, y, z);
        var body = K.sphere(0.22, K.std(0xffffff, { map: K.texLib.paper(), roughness: 0.85, emissive: 0x3a3428, emissiveIntensity: 0.55 }), 12);
        body.scale.set(1, 0.86, 1);
        body.position.y = 0.19;
        g.add(body);
        var capT = K.cyl(0.08, 0.09, 0.05, darkWood, 10);
        capT.position.y = 0.36;
        g.add(capT);
        var capB = K.cyl(0.09, 0.08, 0.04, darkWood, 10);
        g.add(capB);
        var tassel = K.box(0.05, 0.3, 0.02, K.std(0xd6cfbe, { roughness: 0.9 }));
        tassel.position.y = -0.3;
        g.add(tassel);
        var cord = K.cyl(0.01, 0.01, 0.9, darkWood, 5);
        cord.position.y = 0.4;
        g.add(cord);
        W.add(g);
      }
      whiteLantern(-4.3, 2.2, 1.2);
      whiteLantern(4.3, 2.3, 3.95);

      /* ================= 1. o_r4_tablets 牌位供桌 ================= */
      var altarG = new T.Group();
      altarG.position.set(0, 0, -4.3);
      W.add(altarG);

      var altarBody = K.box(3.8, 0.92, 0.95, redLacquer);
      altarG.add(altarBody);
      var altarTop = K.box(4.0, 0.08, 1.1, darkWood);
      altarTop.position.y = 0.92;
      altarG.add(altarTop);
      var altarCloth = K.plane(1.5, 0.42, K.std(0xffffff, { map: clothTex, roughness: 0.9, emissive: 0x1c0605, emissiveIntensity: 0.4 }));
      altarCloth.position.set(0, 0.46, 0.487);
      altarG.add(altarCloth);
      var trimTop = K.box(1.56, 0.045, 0.05, brass);
      trimTop.position.set(0, 0.875, 0.47);
      altarG.add(trimTop);
      var trimBot = K.box(1.56, 0.045, 0.05, brass);
      trimBot.position.set(0, 0.435, 0.47);
      altarG.add(trimBot);

      // 五块牌位：卢公启山 / 卢公承德 / 柳氏 / 卢公承业 / 卢承宗
      var tabletNames = ['卢公启山', '卢公承德', '柳氏', '卢公承业', '卢承宗'];
      var tileTx = [-1.3, -0.65, 0, 0.65, 1.3];
      var tileTilt = [0.1, -0.085, 0.06, -0.1, 0.09];
      var tileYaw = [-0.09, 0.07, -0.05, 0.1, -0.07];
      var tabletRefs = [];
      var ti;
      for (ti = 0; ti < 5; ti++) {
        var tb = K.tablet(tabletNames[ti], { w: 0.3, h: 0.62 });
        tb.position.set(tileTx[ti], 1.0, -0.2);
        tb.rotation.z = tileTilt[ti];
        tb.rotation.y = tileYaw[ti];
        altarG.add(tb);
        tabletRefs.push(tb);
      }

      // 香炉 + 三炷香
      var censer = K.cyl(0.14, 0.18, 0.2, K.std(0x8a6a2a, { metalness: 0.55, roughness: 0.5 }), 14);
      censer.position.set(0.33, 1.0, 0.34);
      altarG.add(censer);
      var stickMat = K.std(0x7a3a22, { roughness: 0.9 });
      var ci;
      for (ci = 0; ci < 3; ci++) {
        var inc = K.cyl(0.008, 0.008, 0.34, stickMat, 5);
        inc.position.set(0.27 + ci * 0.06, 1.16, 0.34);
        inc.rotation.z = (ci - 1) * 0.12;
        altarG.add(inc);
      }

      // 红烛（不带光源，只做火苗）
      var candleFlames = [];
      function altarCandle(x) {
        var stand = K.cyl(0.05, 0.09, 0.12, brass, 10);
        stand.position.set(x, 1.0, 0.16);
        altarG.add(stand);
        var body = K.cyl(0.04, 0.05, 0.3, K.std(0xa5231d, { roughness: 0.7, emissive: 0x3a0806, emissiveIntensity: 0.5 }), 10);
        body.position.set(x, 1.12, 0.16);
        altarG.add(body);
        var flame = K.sphere(0.055, K.basic(0xffb347, { transparent: true, opacity: 0.95, depthWrite: false }), 10);
        flame.scale.set(0.7, 1.5, 0.7);
        flame.position.set(x, 1.52, 0.16);
        altarG.add(flame);
        candleFlames.push(flame);
      }
      altarCandle(-1.72);
      altarCandle(1.72);

      // 供桌暗格（p4_1 解开后滑出，内藏火折子）
      var drawerG = new T.Group();
      drawerG.position.set(0, 0.2, 0);
      altarG.add(drawerG);
      var trayBottom = K.box(0.56, 0.05, 0.42, darkWood);
      trayBottom.position.set(0, 0, 0.27);
      drawerG.add(trayBottom);
      var trayFront = K.box(0.56, 0.18, 0.05, redLacquer);
      trayFront.position.set(0, 0, 0.455);
      drawerG.add(trayFront);
      var traySideL = K.box(0.04, 0.12, 0.42, darkWood);
      traySideL.position.set(-0.26, 0, 0.27);
      drawerG.add(traySideL);
      var traySideR = K.box(0.04, 0.12, 0.42, darkWood);
      traySideR.position.set(0.26, 0, 0.27);
      drawerG.add(traySideR);
      var trayKnob = K.sphere(0.03, brass, 8);
      trayKnob.position.set(0, 0.09, 0.49);
      drawerG.add(trayKnob);
      var drawerGlow = K.sphere(0.07, K.basic(0xffc46a, { transparent: true, opacity: 0.85, depthWrite: false }), 10);
      drawerGlow.position.set(-0.08, 0.16, 0.27);
      drawerGlow.visible = false;
      drawerG.add(drawerGlow);
      var huoMesh = new T.Group();
      var huoBody = K.cyl(0.032, 0.032, 0.13, K.std(0x8a6a2a, { metalness: 0.5, roughness: 0.5 }), 8);
      huoMesh.add(huoBody);
      var huoCap = K.cyl(0.036, 0.036, 0.035, brass, 8);
      huoCap.position.y = 0.13;
      huoMesh.add(huoCap);
      huoMesh.position.set(0.09, 0.05, 0.27);
      huoMesh.visible = false;
      drawerG.add(huoMesh);

      // 暗格铜框
      var frameParts = [
        [0.64, 0.035, 0.05, 0, 0.38, 0.475],
        [0.64, 0.035, 0.05, 0, 0.175, 0.475],
        [0.035, 0.2, 0.05, -0.32, 0.18, 0.475],
        [0.035, 0.2, 0.05, 0.32, 0.18, 0.475]
      ];
      var fi;
      for (fi = 0; fi < frameParts.length; fi++) {
        var fp = frameParts[fi];
        var fm = K.box(fp[0], fp[1], fp[2], brass);
        fm.position.set(fp[3], fp[4], fp[5]);
        altarG.add(fm);
      }
      altarG.add(K.blobShadow(4.6, 1.5, 0.32));

      ctx.reg('o_r4_tablets', altarG, { anchor: [0, 1.3, -3.72], radius: 2.7 });

      /* ================= 2. o_r4_ledger 族谱单页 ================= */
      var ledgerG = new T.Group();
      ledgerG.position.set(-3.6, 0, -4.55);
      W.add(ledgerG);
      var lBody = K.box(0.95, 0.78, 0.55, darkWood);
      ledgerG.add(lBody);
      var lTop = K.box(1.05, 0.06, 0.62, redLacquer);
      lTop.position.y = 0.78;
      ledgerG.add(lTop);
      var lMat = K.plane(0.88, 0.52, K.std(0xffffff, { map: K.texLib.paper(), roughness: 0.95 }));
      lMat.rotation.x = -PI / 2 + 0.35;
      lMat.position.set(0, 0.85, 0.21);
      ledgerG.add(lMat);
      var lPage = K.plane(0.82, 0.47, K.std(0xffffff, { map: ledgerTex, roughness: 0.95, emissive: 0x2a2214, emissiveIntensity: 0.35 }));
      lPage.rotation.x = -PI / 2 + 0.35;
      lPage.position.set(0, 0.86, 0.216);
      ledgerG.add(lPage);
      ledgerG.add(K.blobShadow(1.4, 0.9, 0.3));

      ctx.reg('o_r4_ledger', ledgerG, { anchor: [-3.55, 1.05, -4.1], radius: 2.0 });

      /* ================= 3. o_r4_rule 木牌 ================= */
      var ruleG = new T.Group();
      ruleG.position.set(-6.37, 0, -0.5);
      var ruleBack = K.box(0.06, 1.04, 0.84, darkWood);
      ruleBack.position.set(0, 0.98, 0);
      ruleG.add(ruleBack);
      var ruleFace = K.plane(0.72, 0.9, K.std(0xffffff, { map: ruleTex, roughness: 0.8, emissive: 0x2c1c0c, emissiveIntensity: 0.85 }));
      ruleFace.rotation.y = PI / 2;
      ruleFace.position.set(0.065, 1.05, 0);
      ruleG.add(ruleFace);
      W.add(ruleG);

      ctx.reg('o_r4_rule', ruleG, { anchor: [-6.2, 1.5, -0.5], radius: 2.0 });

      /* ================= 4. o_r4_lamps 七盏长明灯（东墙） ================= */
      var lampG = new T.Group();
      lampG.position.set(5.8, 0, 0.2);
      W.add(lampG);
      var lampBody = K.box(0.5, 0.9, 3.1, darkWood);
      lampG.add(lampBody);
      var lampShelf = K.box(0.6, 0.07, 3.2, redLacquer);
      lampShelf.position.y = 0.9;
      lampG.add(lampShelf);
      var lampBack = K.box(0.08, 1.55, 3.2, darkWood);
      lampBack.position.set(0.3, 0.9, 0);
      lampG.add(lampBack);

      var lampNames = ['魂·一', '魂·二', '魂·三', '魄·一', '魄·二', '魄·三', '魄·四'];
      var lampZ = [-1.15, -0.72, -0.29, 0.25, 0.66, 1.07, 1.48];
      var lamps = [];
      var li;
      for (li = 0; li < 7; li++) {
        var lz = lampZ[li];
        var dish = K.cyl(0.06, 0.085, 0.06, brass, 10);
        dish.position.set(-0.08, 0.97, lz);
        lampG.add(dish);
        var stem = K.cyl(0.032, 0.05, 0.12, brass, 10);
        stem.position.set(-0.08, 1.03, lz);
        lampG.add(stem);
        var bowl = K.cyl(0.085, 0.05, 0.07, brass, 12);
        bowl.position.set(-0.08, 1.15, lz);
        lampG.add(bowl);
        var wick = K.cyl(0.009, 0.009, 0.05, K.std(0x241a14, { roughness: 0.9 }), 5);
        wick.position.set(-0.08, 1.21, lz);
        lampG.add(wick);
        var flame = K.sphere(0.06, K.basic(0xffc35a, { transparent: true, opacity: 0.95, depthWrite: false }), 10);
        flame.scale.set(0.72, 1.55, 0.72);
        flame.position.set(-0.08, 1.3, lz);
        lampG.add(flame);
        var halo = K.sphere(0.13, K.basic(0xffb347, { transparent: true, opacity: 0.16, depthWrite: false }), 10);
        halo.position.set(-0.08, 1.31, lz);
        lampG.add(halo);
        var lbl = K.plane(0.26, 0.1, K.std(0xffffff, {
          map: K.textTex('r4_lamp_label_' + li, lampNames[li], { w: 128, h: 48, bg: '#2a1a10', color: '#e2c070', fontSize: 30, border: '#8a6a2a', borderWidth: 2, font: FONT }),
          roughness: 0.85, emissive: 0x1c1206, emissiveIntensity: 0.4
        }));
        lbl.rotation.y = -PI / 2;
        lbl.position.set(-0.256, 0.72, lz);
        lampG.add(lbl);
        lamps.push({ flame: flame, halo: halo, lit: false });
      }
      // 组标签：三魂灯（北 / 左三）· 七魄灯（南 / 右四）
      var tagSoul = K.plane(0.36, 0.14, K.std(0xffffff, { map: tagSoulTex, roughness: 0.85, emissive: 0x1c1206, emissiveIntensity: 0.45 }));
      tagSoul.rotation.y = -PI / 2;
      tagSoul.position.set(0.252, 1.72, -0.72);
      lampG.add(tagSoul);
      var tagPower = K.plane(0.36, 0.14, K.std(0xffffff, { map: tagPowerTex, roughness: 0.85, emissive: 0x1c1206, emissiveIntensity: 0.45 }));
      tagPower.rotation.y = -PI / 2;
      tagPower.position.set(0.252, 1.72, 0.865);
      lampG.add(tagPower);

      var lampLight = new T.PointLight(0xffb45a, 0.62, 7.5, 1.8);
      lampLight.position.set(-0.7, 1.6, 0.15);
      lampG.add(lampLight);

      function setLamp(idx, on) {
        var L = lamps[idx];
        L.lit = !!on;
        L.flame.visible = L.lit;
        L.halo.visible = L.lit;
      }

      ctx.reg('o_r4_lamps', lampG, { anchor: [5.3, 1.2, 0.2], radius: 2.7 });

      /* ================= 5. o_r4_nameplate 苏氏阿绫生牌（p4_2 后显现） ================= */
      var npG = new T.Group();
      npG.position.set(1.7, 0, -3.32);
      W.add(npG);
      var npBlock = K.box(0.52, 0.12, 0.34, darkWood);
      npBlock.position.set(0, 0, 0.06);
      npG.add(npBlock);
      var npPivot = new T.Group();
      npPivot.position.set(0, 0.08, 0.02);
      npPivot.rotation.x = -0.42;
      npPivot.rotation.y = -0.22;
      npG.add(npPivot);
      var npBoard = K.box(0.46, 1.2, 0.07, K.std(0xffffff, { map: nameplateTex, roughness: 0.85, emissive: 0x241006, emissiveIntensity: 0.5 }));
      npPivot.add(npBoard);
      var npTrim = K.box(0.5, 0.06, 0.09, brass);
      npTrim.position.y = 1.14;
      npPivot.add(npTrim);
      npG.add(K.blobShadow(0.85, 0.65, 0.32));

      ctx.reg('o_r4_nameplate', npG, { anchor: [1.7, 0.8, -3.45], radius: 2.4 });

      /* ================= 6. o_r4_door 暗门（p4_2 后显现）+ 神龛（常显、滑开） ================= */
      var SHRINE_X = 5.6;
      var shrineG = new T.Group();
      shrineG.position.set(SHRINE_X, 0, -5.02);
      W.add(shrineG);
      var shrBody = K.box(1.2, 2.0, 0.6, redLacquer);
      shrineG.add(shrBody);
      var shrNiche = K.box(0.82, 1.1, 0.04, K.std(0x140b08, { roughness: 0.95, emissive: 0x1c0504, emissiveIntensity: 0.55 }));
      shrNiche.position.set(0, 0.42, 0.29);
      shrineG.add(shrNiche);
      var nicheFrame = [
        [0.9, 0.05, 0.05, 0, 1.52, 0.3],
        [0.9, 0.05, 0.05, 0, 0.37, 0.3],
        [0.05, 1.2, 0.05, -0.435, 0.365, 0.3],
        [0.05, 1.2, 0.05, 0.435, 0.365, 0.3]
      ];
      var ni;
      for (ni = 0; ni < nicheFrame.length; ni++) {
        var nf = nicheFrame[ni];
        var nfm = K.box(nf[0], nf[1], nf[2], brass);
        nfm.position.set(nf[3], nf[4], nf[5]);
        shrineG.add(nfm);
      }
      var shrTablet = K.plane(0.3, 0.8, K.std(0xffffff, { map: shrineTabletTex, roughness: 0.85, emissive: 0x200e06, emissiveIntensity: 0.5 }));
      shrTablet.position.set(0, 0.62, 0.315);
      shrineG.add(shrTablet);
      var shrTrim = K.box(1.24, 0.06, 0.05, brass);
      shrTrim.position.set(0, 1.62, 0.29);
      shrineG.add(shrTrim);
      var shrCrown = K.box(1.34, 0.14, 0.74, darkWood);
      shrCrown.position.set(0, 2.0, 0.02);
      shrineG.add(shrCrown);
      var shrCrownTop = K.box(1.02, 0.1, 0.58, darkWood);
      shrCrownTop.position.set(0, 2.14, 0.02);
      shrineG.add(shrCrownTop);
      shrineG.add(K.blobShadow(1.6, 0.9, 0.34));

      var doorG = new T.Group();
      doorG.position.set(5.55, 0, -5.34);
      W.add(doorG);
      var dPostL = K.box(0.1, 2.05, 0.16, darkWood);
      dPostL.position.set(-0.47, 0, 0.06);
      doorG.add(dPostL);
      var dPostR = K.box(0.1, 2.05, 0.16, darkWood);
      dPostR.position.set(0.47, 0, 0.06);
      doorG.add(dPostR);
      var dLintel = K.box(1.04, 0.12, 0.18, darkWood);
      dLintel.position.set(0, 1.96, 0.06);
      doorG.add(dLintel);
      var dVoid = K.box(0.84, 1.96, 0.04, K.std(0x070403, { roughness: 1, emissive: 0x5a0c08, emissiveIntensity: 0.9 }));
      dVoid.position.set(0, 0, 0.02);
      doorG.add(dVoid);
      // 半开的门扇（铰链在右，向室内敞开）
      var dPivot = new T.Group();
      dPivot.position.set(0.42, 0, 0.08);
      dPivot.rotation.y = 0.95;
      var dLeaf = K.box(0.48, 1.9, 0.05, K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.75, emissive: 0x2a0503, emissiveIntensity: 0.45 }));
      dLeaf.position.set(-0.24, 0, 0);
      dPivot.add(dLeaf);
      var dRing = K.cyl(0.06, 0.06, 0.02, brass, 10);
      dRing.rotation.x = PI / 2;
      dRing.position.set(-0.38, 1.05, 0.04);
      dPivot.add(dRing);
      doorG.add(dPivot);
      // 门缝红光
      var dGap = K.plane(0.1, 1.8, K.basic(0xff5a3a, { transparent: true, opacity: 0.72, depthWrite: false }));
      dGap.position.set(-0.34, 0.08, 0.05);
      doorG.add(dGap);
      var dGlowFloor = K.ground(0.9, 0.55, K.basic(0xff3a20, { transparent: true, opacity: 0.2, depthWrite: false }));
      dGlowFloor.position.set(-0.05, 0.03, 0.36);
      doorG.add(dGlowFloor);

      ctx.reg('o_r4_door', doorG, { anchor: [5.4, 1.2, -4.9], radius: 2.1 });

      /* ================= 侧墙牌位架（装饰） ================= */
      function buildShelf(len) {
        var g = new T.Group();
        var body = K.box(0.4, 0.86, len, darkWood);
        g.add(body);
        var top = K.box(0.5, 0.06, len + 0.1, darkWood);
        top.position.y = 0.86;
        g.add(top);
        var back = K.box(0.06, 1.3, len, darkWood);
        back.position.set(-0.24, 0.86, 0);
        g.add(back);
        var sh1 = K.box(0.24, 0.04, len, darkWood);
        sh1.position.set(-0.12, 1.24, 0);
        g.add(sh1);
        var sh2 = K.box(0.24, 0.04, len, darkWood);
        sh2.position.set(-0.12, 1.64, 0);
        g.add(sh2);
        var rows = [{ y: 0.92, x: -0.02 }, { y: 1.28, x: -0.12 }];
        var r, i;
        for (r = 0; r < rows.length; r++) {
          for (i = 0; i < 5; i++) {
            var mt = K.box(0.12, 0.26, 0.05, miniTabletMat);
            mt.position.set(rows[r].x, rows[r].y, -len / 2 + 0.32 + i * ((len - 0.64) / 4));
            mt.rotation.y = PI / 2;
            mt.rotation.z = (((i * 7 + r * 3) % 5) - 2) * 0.018;
            g.add(mt);
          }
        }
        return g;
      }
      var shelfW = buildShelf(3.0);
      shelfW.position.set(-6.06, 0, 2.9);
      W.add(shelfW);
      var shelfE = buildShelf(2.6);
      shelfE.position.set(6.06, 0, 3.7);
      shelfE.rotation.y = PI;
      W.add(shelfE);

      /* ================= 南侧长凳（前景） ================= */
      function bench(x, z) {
        var b = K.box(1.3, 0.44, 0.46, darkWood);
        b.position.set(x, 0, z);
        W.add(b);
        var t = K.box(1.44, 0.06, 0.58, redLacquer);
        t.position.set(x, 0.44, z);
        W.add(t);
      }
      bench(-2.8, 4.95);
      bench(2.8, 4.95);

      /* ================= 香烟 ================= */
      var smokes = [];
      var si;
      for (si = 0; si < 3; si++) {
        var sm = K.sphere(0.07, K.basic(0xcfc6bc, { transparent: true, opacity: 0, depthWrite: false }), 8);
        sm.position.set(0.33, 1.5, -3.96);
        W.add(sm);
        smokes.push({ mesh: sm, phase: si / 3 });
      }

      /* ================= 状态钩子 ================= */
      var drawerTargetZ = 0;
      var shrineTargetX = SHRINE_X;

      ctx.hook(function (state) {
        var solved1 = !!(state && state.solved && state.solved.p4_1);
        var solved2 = !!(state && state.solved && state.solved.p4_2);

        // 牌位归位：扶正牌位，暗格滑出并露出火折子
        drawerTargetZ = solved1 ? 0.42 : 0;
        drawerGlow.visible = solved1;
        huoMesh.visible = solved1;
        for (var i = 0; i < tabletRefs.length; i++) {
          tabletRefs[i].rotation.z = solved1 ? 0 : tileTilt[i];
          tabletRefs[i].rotation.y = solved1 ? 0 : tileYaw[i];
        }

        // 七灯：未解为灯阵初态 [亮亮亮 灭灭灭 亮]，解开后三魂尽灭、四魄全亮
        var pattern = solved2 ? [0, 0, 0, 1, 1, 1, 1] : [1, 1, 1, 0, 0, 0, 1];
        for (var j = 0; j < lamps.length; j++) setLamp(j, pattern[j]);
        lampLight.intensity = solved2 ? 1.05 : 0.62;

        // 神龛向 -x 滑开，露出暗门
        shrineTargetX = solved2 ? (SHRINE_X - 1.0) : SHRINE_X;
      });

      /* ================= 帧动画 ================= */
      ctx.anim(function (dt, t) {
        // 暗格 / 神龛缓动
        drawerG.position.z += (drawerTargetZ - drawerG.position.z) * Math.min(1, dt * 4.5);
        shrineG.position.x += (shrineTargetX - shrineG.position.x) * Math.min(1, dt * 2.6);

        // 供桌红烛火苗
        var i;
        for (i = 0; i < candleFlames.length; i++) {
          var cf = candleFlames[i];
          cf.scale.set(0.7, 1.5 * (1 + Math.sin(t * 15 + i * 2.1) * 0.14 + Math.sin(t * 7.3 + i) * 0.06), 0.7);
        }

        // 长明灯闪烁
        for (i = 0; i < lamps.length; i++) {
          var L = lamps[i];
          if (!L.lit) continue;
          var f = 0.88 + Math.sin(t * 9 + i * 1.7) * 0.1 + Math.sin(t * 17 + i * 0.6) * 0.05;
          L.flame.scale.set(0.72, 1.55 * f, 0.72);
          L.halo.scale.setScalar(0.92 + Math.sin(t * 5.5 + i * 2.3) * 0.1);
          L.halo.material.opacity = 0.13 + 0.05 * f;
        }

        // 红灯笼明暗呼吸
        lanLightA.intensity = 0.55 * (0.88 + Math.sin(t * 4.7) * 0.08 + Math.sin(t * 11.3) * 0.04);
        lanLightB.intensity = 0.5 * (0.88 + Math.cos(t * 5.3) * 0.08 + Math.sin(t * 10.1) * 0.04);

        // 暗门红光
        dGap.material.opacity = 0.6 + Math.sin(t * 3.4) * 0.2;
        dGlowFloor.material.opacity = 0.16 + Math.sin(t * 3.4) * 0.06;

        // 香烟袅袅
        for (i = 0; i < smokes.length; i++) {
          var p = smokes[i];
          var u = (t * 0.17 + p.phase) % 1;
          p.mesh.position.y = 1.5 + u * 0.85;
          p.mesh.position.x = Math.sin(t * 0.7 + i * 2.4 + u * 5) * 0.07 * (0.4 + u);
          p.mesh.position.z = -3.96 + Math.cos(t * 0.6 + i * 1.9) * 0.05 * (0.4 + u);
          p.mesh.scale.setScalar(0.7 + u * 1.8);
          p.mesh.material.opacity = 0.18 * Math.sin(u * PI);
        }
      });
    }
  };
})(window);
