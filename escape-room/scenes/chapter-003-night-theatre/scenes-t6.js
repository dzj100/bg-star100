/**
 * scenes-t6.js — T4 祖师堂（t6）与屋顶跑马廊（t6_gallery）程序化场景（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t6 / global.ES_SCENES.t6_gallery
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;
  var MOON = 0x8ea6b2;
  var FONT = '"KaiTi","STKaiti",serif';

  /* =====================================================================
   * SCENE A：t6 祖师堂
   * ===================================================================== */
  SCENES.t6 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 3.9, face: Math.PI },
    lighting: {
      hemiSky: 0x877566, hemiGround: 0x2b1c16, hemiIntensity: 0.98,
      ambColor: 0x9a8874, ambIntensity: 0.38,
      dirColor: 0x9aa8b8, dirIntensity: 0.46,
      bg: 0x0a0706, ringColor: GOLD_LIT
    },
    colliders: [
      { x: -0.6, z: -4.55, w: 3.9, d: 0.95 },    // 香案
      { x: -3.9, z: -4.2, w: 0.95, d: 0.65 },    // 祖师位次桌
      { x: 2.35, z: -4.9, w: 1.2, d: 0.85 },     // 戏神像底座
      { x: 6.12, z: -1.0, w: 0.5, d: 1.7 },      // 功德柜
      { x: -5.95, z: 2.0, w: 0.55, d: 1.35 }     // 木梯 / 封板
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.85;

      var floorMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.92 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var latticeMat = K.std(0xffffff, { map: K.texLib.wallLattice(), roughness: 0.9 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var lacquer = K.std(0x8c1c16, { roughness: 0.62, metalness: 0.05, emissive: 0x1f0504, emissiveIntensity: 0.25 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var iron = K.std(0x3a3a3c, { metalness: 0.45, roughness: 0.55, emissive: 0x0b0b0d, emissiveIntensity: 0.3 });
      var paperMat = K.std(0xd8c7a2, { roughness: 0.92 });

      var glowTex = K.tex('nt_t6_glow', 128, 128, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,210,140,0.92)');
        g.addColorStop(0.45, 'rgba(255,170,86,0.4)');
        g.addColorStop(1, 'rgba(255,140,60,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
      var smokeTex = K.tex('nt_t6_smoke', 128, 128, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(214,208,196,0.75)');
        g.addColorStop(0.5, 'rgba(200,194,182,0.3)');
        g.addColorStop(1, 'rgba(190,184,172,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });

      /* ---------- 地面 / 墙体 ---------- */
      W.add(K.ground(13, 11, floorMat));
      var runner = K.ground(2.5, 8.6, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      runner.position.set(-0.6, 0.014, 0.6);
      W.add(runner);
      var runnerTrimL = K.box(0.09, 0.02, 8.6, brass); runnerTrimL.position.set(-1.88, 0.016, 0.6); W.add(runnerTrimL);
      var runnerTrimR = K.box(0.09, 0.02, 8.6, brass); runnerTrimR.position.set(0.68, 0.016, 0.6); W.add(runnerTrimR);

      var north = K.box(13.3, WALL_H, 0.24, plasterMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, latticeMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, plasterMat); east.position.set(6.5, 0, 0); W.add(east);

      // 南侧矮墙 +「乐池」门洞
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
        map: K.textTex('nt_t6_backsign', '乐池', {
          w: 128, h: 256, bg: '#1c1110', color: '#e7c66a', fontSize: 58, vertical: true,
          border: '#8a6a2a', borderWidth: 4, font: FONT
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      backSign.position.set(0, 0.01, 0.034);
      backSignGroup.add(backSign);
      W.add(backSignGroup);

      // 墙裙
      var skirtN = K.box(13.1, 0.55, 0.12, darkWood); skirtN.position.set(0, 0, -5.38); W.add(skirtN);
      var skirtW = K.box(0.12, 0.55, 11.0, darkWood); skirtW.position.set(-6.38, 0, 0); W.add(skirtW);
      var skirtE = K.box(0.12, 0.55, 11.0, darkWood); skirtE.position.set(6.38, 0, 0); W.add(skirtE);
      var skirtSL = K.box(5.2, 0.45, 0.1, darkWood); skirtSL.position.set(-3.825, 0, 5.39); W.add(skirtSL);
      var skirtSR = K.box(5.2, 0.45, 0.1, darkWood); skirtSR.position.set(3.825, 0, 5.39); W.add(skirtSR);

      // 顶梁
      var beam1 = K.box(13.0, 0.14, 0.18, darkWood); beam1.position.set(0, 2.56, -2.0); W.add(beam1);
      var beam2 = K.box(13.0, 0.14, 0.18, darkWood); beam2.position.set(0, 2.56, 1.2); W.add(beam2);

      // 北墙「祖师堂」匾额
      var hallPlaque = K.plane(1.55, 0.56, K.std(0xffffff, {
        map: K.textTex('nt_t6_hallplaque', '祖师堂', {
          w: 256, h: 96, bg: '#1c1110', color: '#f0cf7a', fontSize: 56, pad: 10,
          border: '#8a6a2a', borderWidth: 5, font: FONT
        }),
        roughness: 0.8, emissive: 0x2a1d08, emissiveIntensity: 0.5
      }));
      hallPlaque.position.set(-0.6, 2.02, -5.36);
      W.add(hallPlaque);
      var hallPlaqueFrame = K.box(1.72, 0.7, 0.08, darkWood);
      hallPlaqueFrame.position.set(-0.6, 1.96, -5.4);
      W.add(hallPlaqueFrame);

      /* ---------- 香案（北墙中偏西） ---------- */
      var altarGroup = new T.Group();
      altarGroup.position.set(-0.6, 0, -4.55);
      W.add(altarGroup);
      var altBody = K.box(3.9, 0.92, 0.88, redWood); altarGroup.add(altBody);
      var altTop = K.box(4.04, 0.09, 1.0, darkWood); altTop.position.y = 0.92; altarGroup.add(altTop);
      var altTrim = K.box(4.06, 0.035, 0.05, brass); altTrim.position.set(0, 0.9, 0.51); altarGroup.add(altTrim);
      var altApron = K.box(2.4, 0.08, 0.04, brass); altApron.position.set(0, 0.7, 0.46); altarGroup.add(altApron);
      var altPanelL = K.box(0.85, 0.34, 0.04, K.std(0x3a2418, { roughness: 0.82 })); altPanelL.position.set(-1.28, 0.24, 0.45); altarGroup.add(altPanelL);
      var altPanelR = K.box(0.85, 0.34, 0.04, K.std(0x3a2418, { roughness: 0.82 })); altPanelR.position.set(1.28, 0.24, 0.45); altarGroup.add(altPanelR);
      // 香案暗屉
      var drawerGroup = new T.Group();
      drawerGroup.position.set(-0.05, 0.34, 0.44);
      altarGroup.add(drawerGroup);
      var drFront = K.box(0.92, 0.24, 0.05, redWood); drawerGroup.add(drFront);
      var drTrim = K.box(0.8, 0.06, 0.03, brass); drTrim.position.set(0, 0.09, 0.034); drawerGroup.add(drTrim);
      var drKnob = K.sphere(0.034, brass, 8); drKnob.position.set(0, 0.12, 0.055); drawerGroup.add(drKnob);
      var drTray = K.box(0.86, 0.12, 0.46, K.std(0x5c1010, { roughness: 0.88, emissive: 0x1c0504, emissiveIntensity: 0.3 }));
      drTray.position.set(0, 0.01, -0.25); drawerGroup.add(drTray);
      // 铜火钳
      var tongGroup = new T.Group();
      tongGroup.position.set(0, 0.13, -0.13);
      drawerGroup.add(tongGroup);
      var tongA = K.box(0.035, 0.035, 0.46, iron); tongA.position.set(-0.035, 0, 0); tongA.rotation.x = 0.07; tongGroup.add(tongA);
      var tongB = K.box(0.035, 0.035, 0.46, iron); tongB.position.set(0.035, 0, 0); tongB.rotation.x = -0.07; tongGroup.add(tongB);
      var tongHandle = K.box(0.14, 0.05, 0.1, brass); tongHandle.position.set(0, 0, -0.22); tongGroup.add(tongHandle);
      var tongTipA = K.box(0.04, 0.04, 0.12, iron); tongTipA.position.set(-0.06, 0, 0.28); tongTipA.rotation.y = -0.35; tongGroup.add(tongTipA);
      var tongTipB = K.box(0.04, 0.04, 0.12, iron); tongTipB.position.set(0.06, 0, 0.28); tongTipB.rotation.y = 0.35; tongGroup.add(tongTipB);
      var drGlowMat = K.basic(0xffd68a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var drGlow = new T.Mesh(new T.PlaneGeometry(1.15, 0.8), drGlowMat);
      drGlow.rotation.x = -Math.PI / 2; drGlow.position.set(0, 0.28, 0.02); altarGroup.add(drGlow);
      var drLight = new T.PointLight(CANDLE, 0, 4.4, 1.8);
      drLight.position.set(-0.65, 1.0, -4.2); W.add(drLight);

      // 香炉
      var censer = new T.Group();
      censer.position.set(-0.04, 1.01, 0.24);
      altarGroup.add(censer);
      var csBody = K.cyl(0.14, 0.17, 0.17, K.std(0x5a4a2a, { metalness: 0.5, roughness: 0.45, emissive: 0x1c1608, emissiveIntensity: 0.3 }), 12);
      csBody.position.y = 0.06; censer.add(csBody);
      var csRim = K.cyl(0.17, 0.15, 0.04, brass, 12); csRim.position.y = 0.22; censer.add(csRim);
      var csLegL = K.box(0.04, 0.08, 0.04, brass); csLegL.position.set(-0.11, 0, 0.02); censer.add(csLegL);
      var csLegR = K.box(0.04, 0.08, 0.04, brass); csLegR.position.set(0.11, 0, 0.02); censer.add(csLegR);
      var csEarL = new T.Mesh(new T.TorusGeometry(0.045, 0.014, 6, 10), brass); csEarL.position.set(-0.17, 0.22, 0); csEarL.rotation.y = Math.PI / 2; censer.add(csEarL);
      var csEarR = new T.Mesh(new T.TorusGeometry(0.045, 0.014, 6, 10), brass); csEarR.position.set(0.17, 0.22, 0); csEarR.rotation.y = Math.PI / 2; censer.add(csEarR);
      for (var sti = 0; sti < 3; sti++) {
        var stick = K.cyl(0.006, 0.006, 0.22, K.std(0x8a5a3a, { roughness: 0.8 }), 5);
        stick.position.set(-0.05 + sti * 0.05, 0.22, 0.01);
        censer.add(stick);
        var ember = K.sphere(0.012, K.basic(0xff8a4a), 6);
        ember.position.set(-0.05 + sti * 0.05, 0.45, 0.01);
        censer.add(ember);
      }

      // 香烟（多片上升烟缕）
      var smokePuffs = [];
      for (var spi = 0; spi < 5; spi++) {
        var smMat = K.basic(0xd6d0c4, { map: smokeTex, transparent: true, opacity: 0, depthWrite: false });
        var sm = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), smMat);
        sm.position.set(-0.06, 1.3, -4.25);
        W.add(sm);
        smokePuffs.push({ mesh: sm, mat: smMat, phase: spi * 0.2 });
      }

      // 烛台两支
      var candles = [];
      var candlePos = [[-1.62, 1.01, 0.16], [1.58, 1.01, 0.16]];
      for (var cni = 0; cni < candlePos.length; cni++) {
        var cn = K.candle({ h: 0.28, intensity: 0.62 });
        cn.position.set(candlePos[cni][0], 1.01, candlePos[cni][2]);
        altarGroup.add(cn);
        cn.userData.setLit(true);
        candles.push(cn);
      }

      /* ---------- 四块祖师牌位（错位 / 归位两组） ---------- */
      var tabletDefs = [
        { id: 'left1', name: '喜神', x: -1.05, w: 0.3, h: 0.6 },
        { id: 'main', name: '老郎神', x: 0, w: 0.34, h: 0.7 },
        { id: 'right1', name: '武猖神', x: 1.05, w: 0.3, h: 0.6 },
        { id: 'last', name: '旗神', x: 1.68, w: 0.25, h: 0.5 }
      ];
      var tabletGroups = {};
      for (var tdi = 0; tdi < tabletDefs.length; tdi++) {
        var td = tabletDefs[tdi];
        var tg = K.tablet(td.name, { w: td.w, h: td.h });
        tabletGroups[td.id] = tg;
      }
      // 错位组：左一=武猖神，正位=旗神，右一=老郎神，末位=喜神
      var shuffledGroup = new T.Group();
      altarGroup.add(shuffledGroup);
      var shuffledMap = { left1: 'right1', main: 'last', right1: 'main', last: 'left1' };
      for (var sk in shuffledMap) {
        var shSrc = tabletDefs.filter(function (d) { return d.id === sk; })[0];
        var shTab = tabletGroups[shuffledMap[sk]].clone(true);
        shTab.position.set(shSrc.x, 1.01, -0.06);
        shTab.rotation.y = (sk === 'main' ? 0.05 : sk === 'last' ? -0.12 : (Math.random() - 0.5) * 0.08);
        shuffledGroup.add(shTab);
      }
      // 归位组
      var arrangedGroup = new T.Group();
      arrangedGroup.visible = false;
      altarGroup.add(arrangedGroup);
      for (var ati = 0; ati < tabletDefs.length; ati++) {
        var atd = tabletDefs[ati];
        var atab = tabletGroups[atd.id];
        atab.position.set(atd.x, 1.01, -0.06);
        arrangedGroup.add(atab);
      }
      var altShadow = K.blobShadow(4.4, 1.45, 0.36); altShadow.position.set(-0.6, 0.016, -4.45); W.add(altShadow);
      ctx.reg('o_t6_tablets', altarGroup, { anchor: [-0.6, 1.15, -4.05], radius: 2.5 });

      /* ---------- 祖师位次桌（西北） ---------- */
      var orderGroup = new T.Group();
      orderGroup.position.set(-3.9, 0, -4.2);
      W.add(orderGroup);
      var orBase = K.box(0.8, 0.72, 0.56, redWood); orderGroup.add(orBase);
      var orTop = K.box(0.9, 0.06, 0.66, darkWood); orTop.position.y = 0.72; orderGroup.add(orTop);
      var orTrim = K.box(0.84, 0.03, 0.04, brass); orTrim.position.set(0, 0.7, 0.29); orderGroup.add(orTrim);
      var orBoard = K.box(0.84, 0.94, 0.06, darkWood); orBoard.position.set(0, 0.78, -0.02); orBoard.rotation.x = -0.14; orderGroup.add(orBoard);
      var orTex = K.tex('nt_t6_order', 256, 310, function (c, w, h) {
        c.fillStyle = '#d9caa8'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 50; i++) {
          c.fillStyle = 'rgba(110,82,48,' + Math.random() * 0.12 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 3);
        }
        c.strokeStyle = '#7a1a14'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#5a1812'; c.font = '700 34px ' + FONT; c.textAlign = 'center';
        c.fillText('祖师位次', w / 2, 56);
        c.strokeStyle = 'rgba(122,26,20,0.6)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(30, 76); c.lineTo(w - 30, 76); c.stroke();
        c.fillStyle = '#2e1c12'; c.font = '700 28px ' + FONT;
        var lines = ['正位 · 老郎神', '左一 · 喜神', '右一 · 武猖神', '末位 · 旗神'];
        for (var i2 = 0; i2 < lines.length; i2++) c.fillText(lines[i2], w / 2, 120 + i2 * 46);
      });
      var orPaper = K.plane(0.74, 0.86, K.std(0xffffff, { map: orTex, roughness: 0.9, emissive: 0x2e2412, emissiveIntensity: 0.58 }));
      orPaper.position.set(0, 0.82, 0.035);
      orPaper.rotation.x = -0.14;
      orderGroup.add(orPaper);
      var orShadow = K.blobShadow(1.15, 0.9, 0.32); orShadow.position.set(0, 0.015, 0.04); orderGroup.add(orShadow);
      ctx.reg('o_t6_order', orderGroup, { anchor: [-3.9, 1.15, -3.85], radius: 2.1 });

      /* ---------- 戏神像（北墙东段） ---------- */
      var shrineGroup = new T.Group();
      shrineGroup.position.set(2.35, 0, -4.9);
      W.add(shrineGroup);
      var shBase = K.box(1.15, 0.55, 0.85, redWood); shrineGroup.add(shBase);
      var shBaseTop = K.box(1.23, 0.07, 0.93, darkWood); shBaseTop.position.y = 0.55; shrineGroup.add(shBaseTop);
      var shBaseTrim = K.box(1.17, 0.04, 0.05, brass); shBaseTrim.position.set(0, 0.5, 0.44); shrineGroup.add(shBaseTrim);
      var shBasePanel = K.plane(0.94, 0.36, K.std(0xffffff, {
        map: K.textTex('nt_t6_shrinebase', ['……收锣散戏', '魂自去。'], {
          w: 256, h: 120, bg: '#c9b78f', color: '#3a1c12', fontSize: 32, lineHeight: 46,
          border: '#7a5a2a', borderWidth: 3, font: FONT
        }),
        roughness: 0.92, emissive: 0x201808, emissiveIntensity: 0.5
      }));
      shBasePanel.position.set(0, 0.08, 0.47);
      shrineGroup.add(shBasePanel);
      // 神袍与身体
      var shRobe = K.cyl(0.26, 0.44, 0.86, K.std(0x7e1a14, { roughness: 0.68, emissive: 0x220705, emissiveIntensity: 0.32 }), 14);
      shRobe.position.set(0, 0.62, 0); shrineGroup.add(shRobe);
      var shTrim = K.cyl(0.27, 0.27, 0.06, brass, 14); shTrim.position.set(0, 1.32, 0); shrineGroup.add(shTrim);
      var shSash = K.box(0.3, 0.7, 0.05, K.std(0xc9a24a, { roughness: 0.5, metalness: 0.3, emissive: 0x302208, emissiveIntensity: 0.35 }));
      shSash.position.set(0, 0.72, 0.4); shSash.rotation.x = -0.08; shrineGroup.add(shSash);
      // 交领
      var shCollarL = K.box(0.07, 0.36, 0.05, K.std(0xe0d2b4, { roughness: 0.8 }));
      shCollarL.position.set(-0.13, 1.14, 0.27); shCollarL.rotation.z = -0.32; shrineGroup.add(shCollarL);
      var shCollarR = K.box(0.07, 0.36, 0.05, K.std(0xe0d2b4, { roughness: 0.8 }));
      shCollarR.position.set(0.13, 1.14, 0.27); shCollarR.rotation.z = 0.32; shrineGroup.add(shCollarR);
      // 袖手
      var shSleeveL = K.cyl(0.095, 0.13, 0.42, K.std(0x6e1610, { roughness: 0.7 }), 10);
      shSleeveL.position.set(-0.31, 0.92, 0.16); shSleeveL.rotation.z = 0.26; shSleeveL.rotation.x = -0.28; shrineGroup.add(shSleeveL);
      var shSleeveR = K.cyl(0.095, 0.13, 0.42, K.std(0x6e1610, { roughness: 0.7 }), 10);
      shSleeveR.position.set(0.31, 0.92, 0.16); shSleeveR.rotation.z = -0.26; shSleeveR.rotation.x = -0.28; shrineGroup.add(shSleeveR);
      // 头 / 脸 / 冠
      var faceTex = K.tex('nt_t6_face', 160, 160, function (c, w, h) {
        c.fillStyle = '#8e7c68'; c.fillRect(0, 0, w, h);
        var g = c.createRadialGradient(w / 2, h * 0.45, 8, w / 2, h * 0.5, w * 0.6);
        g.addColorStop(0, 'rgba(178,160,134,1)');
        g.addColorStop(0.72, 'rgba(132,114,92,1)');
        g.addColorStop(1, 'rgba(72,56,42,1)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#1a0f0a'; c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(38, 62); c.quadraticCurveTo(54, 50, 70, 62); c.stroke();
        c.beginPath(); c.moveTo(90, 62); c.quadraticCurveTo(106, 50, 122, 62); c.stroke();
        c.fillStyle = '#140b08';
        c.beginPath(); c.ellipse(54, 66, 9, 4, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(106, 66, 9, 4, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#1a0f0a'; c.lineWidth = 5;
        c.beginPath(); c.moveTo(80, 68); c.lineTo(74, 92); c.lineTo(86, 92); c.stroke();
        c.strokeStyle = '#2a1510'; c.lineWidth = 7;
        c.beginPath(); c.moveTo(48, 114); c.quadraticCurveTo(80, 138, 112, 108); c.stroke();
        c.strokeStyle = 'rgba(240,226,196,0.9)'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(50, 113); c.quadraticCurveTo(80, 132, 110, 108); c.stroke();
        for (var i = 0; i < 60; i++) {
          c.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.2 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 1 + Math.random() * 3);
        }
      });
      var shHead = K.sphere(0.2, K.std(0x4a3528, { roughness: 0.82, emissive: 0x140c08, emissiveIntensity: 0.3 }), 14);
      shHead.position.set(0, 1.62, 0.02); shrineGroup.add(shHead);
      var shFace = K.plane(0.32, 0.32, K.std(0xffffff, { map: faceTex, roughness: 0.86, emissive: 0x3a2c1e, emissiveIntensity: 0.6 }));
      shFace.position.set(0, 1.46, 0.232); shFace.rotation.y = 0; shrineGroup.add(shFace);
      var shCrown = K.cyl(0.16, 0.21, 0.2, K.std(0x2a1a12, { roughness: 0.7, metalness: 0.2, emissive: 0x120b06, emissiveIntensity: 0.35 }), 12);
      shCrown.position.set(0, 1.76, 0.0); shrineGroup.add(shCrown);
      var shCrownBand = K.box(0.44, 0.05, 0.34, brass); shCrownBand.position.set(0, 1.82, 0.02); shrineGroup.add(shCrownBand);
      var shCrownGem = K.sphere(0.045, K.std(0xb3261e, { roughness: 0.3, metalness: 0.2, emissive: 0x6a0d09, emissiveIntensity: 0.7 }), 10);
      shCrownGem.position.set(0, 1.92, 0.14); shrineGroup.add(shCrownGem);
      // 神像背后光晕
      var auraMat = K.basic(0xffb463, { map: glowTex, transparent: true, opacity: 0.26, depthWrite: false });
      var aura = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), auraMat);
      aura.position.set(0, 1.5, -0.42);
      shrineGroup.add(aura);
      var shShadow = K.blobShadow(1.6, 1.25, 0.34); shShadow.position.set(0, 0.016, 0.02); shrineGroup.add(shShadow);
      ctx.reg('o_t6_shrine', shrineGroup, { anchor: [2.35, 1.45, -4.3], radius: 2.2 });

      /* ---------- 功德牌（西墙中段） ---------- */
      var plaqueGroup = new T.Group();
      plaqueGroup.position.set(-6.34, 0, -1.2);
      W.add(plaqueGroup);
      var plBoard = K.box(0.09, 0.98, 1.66, redWood); plBoard.position.set(0, 0.92, 0); plaqueGroup.add(plBoard);
      var plFrameT = K.box(0.11, 0.09, 1.76, darkWood); plFrameT.position.set(-0.01, 1.86, 0); plaqueGroup.add(plFrameT);
      var plFrameB = K.box(0.11, 0.09, 1.76, darkWood); plFrameB.position.set(-0.01, 0.86, 0); plaqueGroup.add(plFrameB);
      var plTex = K.tex('nt_t6_plaque', 340, 190, function (c, w, h) {
        c.fillStyle = '#241611'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#c9a24a'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#f0cf7a'; c.font = '700 38px ' + FONT; c.textAlign = 'center';
        c.fillText('封箱夜 · 民国八年', w / 2, 76);
        c.fillStyle = '#e2cfa2'; c.font = '700 29px ' + FONT;
        c.fillText('重修戏楼功德记', w / 2, 136);
      });
      var plFace = K.plane(1.46, 0.82, K.std(0xffffff, { map: plTex, roughness: 0.86, emissive: 0x241708, emissiveIntensity: 0.42 }));
      plFace.rotation.y = Math.PI / 2;
      plFace.position.set(0.06, 1.0, -0.73);
      plaqueGroup.add(plFace);
      ctx.reg('o_t6_plaque', plaqueGroup, { anchor: [-5.65, 1.35, -1.2], radius: 2.0 });

      /* ---------- 功德柜（东墙中段，嵌墙） ---------- */
      var boxGroup = new T.Group();
      boxGroup.position.set(6.12, 0, -1.0);
      W.add(boxGroup);
      var bxBody = K.box(0.56, 1.86, 1.56, redWood); boxGroup.add(bxBody);
      var bxTop = K.box(0.64, 0.11, 1.66, darkWood); bxTop.position.y = 1.86; boxGroup.add(bxTop);
      var bxBase = K.box(0.64, 0.14, 1.66, darkWood); boxGroup.add(bxBase);
      var bxTrimT = K.box(0.6, 0.04, 1.6, brass); bxTrimT.position.y = 1.82; boxGroup.add(bxTrimT);
      // 柜内暗腔
      var bxInner = K.plane(1.24, 1.42, K.basic(0x0d0806));
      bxInner.rotation.y = -Math.PI / 2;
      bxInner.position.set(-0.29, 0.26, 0.62);
      boxGroup.add(bxInner);
      // 便笺
      var bxNoteTex = K.tex('nt_t6_note', 180, 220, function (c, w, h) {
        c.fillStyle = '#d9caa8'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 30; i++) {
          c.fillStyle = 'rgba(110,82,48,' + Math.random() * 0.14 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 1 + Math.random() * 3);
        }
        c.strokeStyle = '#7a1a14'; c.lineWidth = 3; c.strokeRect(7, 7, w - 14, h - 14);
        c.fillStyle = '#4a1c12'; c.font = '700 24px ' + FONT; c.textAlign = 'center';
        c.fillText('沈浮生', w / 2, 42); c.fillText('便笺 · 二', w / 2, 72);
        c.strokeStyle = 'rgba(60,30,20,0.55)'; c.lineWidth = 3;
        for (var l = 0; l < 5; l++) {
          c.beginPath(); c.moveTo(24, 100 + l * 20); c.lineTo(w - 24, 100 + l * 20); c.stroke();
        }
      });
      var bxNote = K.plane(0.42, 0.52, K.std(0xffffff, { map: bxNoteTex, roughness: 0.9, emissive: 0x2e2616, emissiveIntensity: 0.58 }));
      bxNote.rotation.y = -Math.PI / 2;
      bxNote.position.set(-0.28, 0.72, 0.64);
      boxGroup.add(bxNote);
      var bxGlowMat = K.basic(0xffd68a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var bxGlow = new T.Mesh(new T.PlaneGeometry(1.7, 1.9), bxGlowMat);
      bxGlow.rotation.y = -Math.PI / 2;
      bxGlow.position.set(-0.34, 0.92, 0);
      boxGroup.add(bxGlow);
      // 两扇柜门（合页在外侧）
      var bxDoorL = new T.Group();
      bxDoorL.position.set(-0.3, 0.2, -0.74);
      boxGroup.add(bxDoorL);
      var bxPanelL = K.box(0.07, 1.48, 0.7, redWood); bxPanelL.position.set(0, 0, 0.35); bxDoorL.add(bxPanelL);
      var bxInsetL = K.box(0.03, 0.9, 0.46, K.std(0x3a2418, { roughness: 0.82 })); bxInsetL.position.set(-0.04, 0.28, 0.35); bxDoorL.add(bxInsetL);
      var bxDoorR = new T.Group();
      bxDoorR.position.set(-0.3, 0.2, 0.74);
      boxGroup.add(bxDoorR);
      var bxPanelR = K.box(0.07, 1.48, 0.7, redWood); bxPanelR.position.set(0, 0, -0.35); bxDoorR.add(bxPanelR);
      var bxInsetR = K.box(0.03, 0.9, 0.46, K.std(0x3a2418, { roughness: 0.82 })); bxInsetR.position.set(-0.04, 0.28, -0.35); bxDoorR.add(bxInsetR);
      // 铜码锁
      var bxLockPlate = K.box(0.09, 0.34, 0.46, brass); bxLockPlate.position.set(-0.36, 0.86, 0);
      boxGroup.add(bxLockPlate);
      for (var dl = 0; dl < 4; dl++) {
        var dial = K.cyl(0.04, 0.04, 0.04, K.std(0x3a2418, { roughness: 0.5, metalness: 0.4 }), 8);
        dial.rotation.z = Math.PI / 2;
        dial.position.set(-0.41, 0.98, -0.135 + dl * 0.09);
        boxGroup.add(dial);
      }
      var bxShadow = K.blobShadow(1.0, 1.9, 0.34); bxShadow.position.set(5.95, 0.016, -1.0); W.add(bxShadow);
      var boxGlowLight = new T.PointLight(CANDLE, 0, 6.5, 1.8);
      boxGlowLight.position.set(5.25, 1.25, -1.0);
      W.add(boxGlowLight);
      ctx.reg('o_t6_box', boxGroup, { anchor: [5.45, 1.15, -1.0], radius: 2.2 });

      /* ---------- 侧幕门（北墙东段） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(5.45, 0, -5.34);
      W.add(doorGroup);
      var doorVoid = K.plane(1.62, 2.2, K.basic(0x060404));
      doorVoid.position.set(0, 0.02, 0.02); doorGroup.add(doorVoid);
      var dFrameL = K.box(0.14, 2.36, 0.18, darkWood); dFrameL.position.set(-0.82, 0, 0.04); doorGroup.add(dFrameL);
      var dFrameR = K.box(0.14, 2.36, 0.18, darkWood); dFrameR.position.set(0.82, 0, 0.04); doorGroup.add(dFrameR);
      var dFrameT = K.box(1.78, 0.16, 0.18, darkWood); dFrameT.position.set(0, 2.34, 0.04); doorGroup.add(dFrameT);
      var dPlaque = K.plane(0.78, 0.42, K.std(0xffffff, {
        map: K.textTex('nt_t6_doorplaque', '侧幕门', {
          w: 192, h: 100, bg: '#1c1110', color: '#f0cf7a', fontSize: 48, pad: 8,
          border: '#8a6a2a', borderWidth: 4, font: FONT
        }),
        roughness: 0.8, emissive: 0x2a1d08, emissiveIntensity: 0.5
      }));
      dPlaque.position.set(0, 2.0, 0.14);
      doorGroup.add(dPlaque);
      var doorHinge = new T.Group();
      doorHinge.position.set(-0.8, 0, 0.07);
      doorGroup.add(doorHinge);
      var doorPanel = K.box(1.58, 2.2, 0.07, redWood); doorPanel.position.set(0.8, 0, 0); doorHinge.add(doorPanel);
      var doorCurtain = K.plane(1.1, 1.9, K.std(0xffffff, { map: K.texLib.curtainVelvet(), roughness: 0.94, emissive: 0x1a0504, emissiveIntensity: 0.4 }));
      doorCurtain.position.set(0.8, 0.1, 0.08);
      doorHinge.add(doorCurtain);
      var doorRing = new T.Mesh(new T.TorusGeometry(0.085, 0.022, 6, 14), brass);
      doorRing.position.set(1.38, 1.1, 0.11);
      doorHinge.add(doorRing);
      // 门闩（横木 + 绳扣）
      var barGroup = new T.Group();
      barGroup.position.set(0.42, 1.16, 0.16);
      doorGroup.add(barGroup);
      var doorBar = K.box(1.55, 0.11, 0.09, darkWood); doorBar.position.set(0, 0, 0); barGroup.add(doorBar);
      var barBandL = K.box(0.07, 0.14, 0.12, iron); barBandL.position.set(-0.62, -0.01, 0); barGroup.add(barBandL);
      var barBandR = K.box(0.07, 0.14, 0.12, iron); barBandR.position.set(0.62, -0.01, 0); barGroup.add(barBandR);
      var barRope = K.cyl(0.018, 0.018, 0.52, K.std(0x9a8a62, { roughness: 0.9 }), 6);
      barRope.position.set(0.62, 0.05, 0.06); barRope.rotation.z = 0.2; barGroup.add(barRope);
      var doorGlowMat = K.basic(0xffb463, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var doorGlow = new T.Mesh(new T.PlaneGeometry(2.4, 2.2), doorGlowMat);
      doorGlow.position.set(0, 0.05, 0.16); doorGroup.add(doorGlow);
      var doorLight = new T.PointLight(CANDLE, 0, 6.5, 1.7);
      doorLight.position.set(5.3, 1.5, -4.25);
      W.add(doorLight);
      ctx.reg('o_t6_stagedoor', doorGroup, { anchor: [5.45, 1.25, -4.75], radius: 2.0 });

      /* ---------- 跑马廊木梯入口（西墙南段，祭祖后显露） ---------- */
      // 未解时的封板
      var galleryBlock = new T.Group();
      galleryBlock.position.set(-6.32, 0, 2.0);
      W.add(galleryBlock);
      var gbBoard = K.box(0.1, 2.05, 1.42, redWood); galleryBlock.add(gbBoard);
      var gbPostL = K.box(0.12, 2.15, 0.1, darkWood); gbPostL.position.set(-0.02, 0, -0.7); galleryBlock.add(gbPostL);
      var gbPostR = K.box(0.12, 2.15, 0.1, darkWood); gbPostR.position.set(-0.02, 0, 0.7); galleryBlock.add(gbPostR);
      var sealMat = K.std(0xe2d4b2, { roughness: 0.92, emissive: 0x1c180f, emissiveIntensity: 0.3 });
      var gbSeal1 = K.box(0.03, 0.14, 1.36, sealMat); gbSeal1.position.set(0.06, 1.16, 0); gbSeal1.rotation.x = 0.24; galleryBlock.add(gbSeal1);
      var gbSeal2 = K.box(0.03, 0.14, 1.36, sealMat); gbSeal2.position.set(0.06, 1.12, 0); gbSeal2.rotation.x = -0.26; galleryBlock.add(gbSeal2);
      var gbSealRed = K.plane(0.42, 0.42, K.std(0xffffff, {
        map: K.textTex('nt_t6_seal', '封', { w: 128, h: 128, bg: '#b3261e', color: '#f0e6d2', fontSize: 78, font: FONT }),
        roughness: 0.85, emissive: 0x3a0806, emissiveIntensity: 0.35
      }));
      gbSealRed.rotation.y = Math.PI / 2;
      gbSealRed.position.set(0.075, 0.76, 0);
      galleryBlock.add(gbSealRed);

      // 显露的梯子与月光入口
      var galleryGroup = new T.Group();
      galleryGroup.position.set(-6.32, 0, 2.0);
      galleryGroup.visible = false;
      W.add(galleryGroup);
      var glVoid = K.plane(1.28, 2.1, K.basic(0x050608));
      glVoid.rotation.y = Math.PI / 2;
      glVoid.position.set(0.02, 0.02, 0);
      galleryGroup.add(glVoid);
      var glFrameL = K.box(0.12, 2.2, 0.14, darkWood); glFrameL.position.set(0.04, 0, -0.7); galleryGroup.add(glFrameL);
      var glFrameR = K.box(0.12, 2.2, 0.14, darkWood); glFrameR.position.set(0.04, 0, 0.7); galleryGroup.add(glFrameR);
      var glFrameT = K.box(0.12, 0.14, 1.54, darkWood); glFrameT.position.set(0.04, 2.14, 0); galleryGroup.add(glFrameT);
      // 梯子：两根竖档 + 横档
      var glRailA = K.box(0.07, 2.3, 0.07, K.std(0xb08a5a, { map: K.texLib.wood(), roughness: 0.8 }));
      glRailA.position.set(0.3, 0, -0.3); glRailA.rotation.z = -0.1; galleryGroup.add(glRailA);
      var glRailB = K.box(0.07, 2.3, 0.07, K.std(0xb08a5a, { map: K.texLib.wood(), roughness: 0.8 }));
      glRailB.position.set(0.3, 0, 0.3); glRailB.rotation.z = -0.1; galleryGroup.add(glRailB);
      for (var glr = 0; glr < 6; glr++) {
        var rung = K.box(0.06, 0.06, 0.66, K.std(0x8a6a44, { roughness: 0.8 }));
        rung.position.set(0.3 + glr * 0.035, 0.18 + glr * 0.34, 0);
        galleryGroup.add(rung);
      }
      var glGlowMat = K.basic(0x9fc0dc, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var glGlow = new T.Mesh(new T.PlaneGeometry(2.0, 1.8), glGlowMat);
      glGlow.rotation.x = -Math.PI / 2;
      glGlow.position.set(0.78, 0.03, 0);
      galleryGroup.add(glGlow);
      var galleryLight = new T.PointLight(0x8fb4c8, 0, 7, 1.7);
      galleryLight.position.set(-5.3, 1.5, 2.0);
      W.add(galleryLight);
      var galleryPlaque = K.plane(0.6, 0.34, K.std(0xffffff, {
        map: K.textTex('nt_t6_galleryplaque', '跑马廊', {
          w: 192, h: 96, bg: '#1c1110', color: '#e7c66a', fontSize: 44, pad: 8,
          border: '#8a6a2a', borderWidth: 4, font: FONT
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      galleryPlaque.rotation.y = Math.PI / 2;
      galleryPlaque.position.set(-6.3, 1.78, 2.0);
      W.add(galleryPlaque);
      ctx.reg('o_t6_gallery', galleryGroup, { anchor: [-5.15, 1.2, 2.1], radius: 1.8 });

      /* ---------- 蒲团与角落陈设 ---------- */
      for (var pui = 0; pui < 2; pui++) {
        var pu = K.cyl(0.42, 0.44, 0.1, K.std(0x9a7a4a, { roughness: 0.92 }), 16);
        pu.position.set(-0.6, 0, -2.75 - pui * 0.95);
        W.add(pu);
        var puTop = K.cyl(0.38, 0.4, 0.03, K.std(0xb28c54, { roughness: 0.9 }), 16);
        puTop.position.set(-0.6, 0.09, -2.75 - pui * 0.95);
        W.add(puTop);
      }
      // 东墙南段功德箱/长凳
      var bench = K.box(1.3, 0.42, 0.42, darkWood); bench.position.set(5.75, 0, 2.2); bench.rotation.y = Math.PI / 2; W.add(bench);
      var benchTop = K.box(1.36, 0.06, 0.48, redWood); benchTop.position.set(5.75, 0.42, 2.2); benchTop.rotation.y = Math.PI / 2; W.add(benchTop);

      /* ---------- 灯光 ---------- */
      var roomWarm = new T.PointLight(CANDLE, 1.38, 12, 1.7);
      roomWarm.position.set(-0.6, 2.12, 0.8);
      W.add(roomWarm);
      var altarLight = new T.PointLight(CANDLE, 1.22, 8.5, 1.7);
      altarLight.position.set(-0.6, 1.75, -3.3);
      W.add(altarLight);
      var shrineLight = new T.PointLight(0xffc27a, 0.72, 8, 1.7);
      shrineLight.position.set(2.5, 2.0, -3.4);
      W.add(shrineLight);
      var coldFill = new T.PointLight(0x6f8aa2, 0.6, 11, 1.7);
      coldFill.position.set(4.8, 2.1, 1.6);
      W.add(coldFill);
      var westFill = new T.PointLight(0xffc890, 0.5, 8.5, 1.7);
      westFill.position.set(-4.4, 2.0, 0.4);
      W.add(westFill);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 60, mode: 'dust', color: 0xd8c8ac, size: 0.03, opacity: 0.16,
        area: { x: 0, z: 0, y: 2.1, w: 11, d: 8.5, h: 2.0 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var altarDone = false, caseOpen = false, galleryDone = false;
      var altarCur = 0, caseCur = 0, galleryCur = 0, doorCur = 0, barCur = 0;

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        altarDone = !!(fl.t6_altar_done || so.p6_1);
        caseOpen = !!(fl.t6_case_open || so.p6_2);
        galleryDone = !!(fl.t6_gallery_done || so.p6_3);
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        // 牌位归位 / 暗屉
        altarCur += ((altarDone ? 1 : 0) - altarCur) * Math.min(1, dt * 2.8);
        var ae = altarCur * altarCur * (3 - 2 * altarCur);
        shuffledGroup.visible = ae < 0.45;
        arrangedGroup.visible = ae >= 0.45;
        drawerGroup.position.z = 0.44 + 0.34 * ae;
        tongGroup.visible = ae > 0.62;
        drGlowMat.opacity = ae * 0.44;
        drLight.intensity = ae * (1.15 + Math.sin(t * 6.8) * 0.06);

        // 功德柜
        caseCur += ((caseOpen ? 1 : 0) - caseCur) * Math.min(1, dt * 3.0);
        var ce = caseCur * caseCur * (3 - 2 * caseCur);
        bxDoorL.rotation.y = -1.32 * ce;
        bxDoorR.rotation.y = 1.32 * ce;
        bxGlowMat.opacity = ce * (0.62 + Math.sin(t * 2.4) * 0.06);
        boxGlowLight.intensity = ce * (1.35 + Math.sin(t * 5.6) * 0.08);

        // 跑马廊入口
        galleryCur += ((altarDone ? 1 : 0) - galleryCur) * Math.min(1, dt * 2.8);
        var ge = galleryCur * galleryCur * (3 - 2 * galleryCur);
        galleryBlock.visible = ge < 0.42;
        galleryGroup.visible = ge >= 0.42;
        glGlowMat.opacity = ge * 0.5;
        galleryLight.intensity = ge * (0.85 + Math.sin(t * 1.6) * 0.05);

        // 侧幕门
        barCur += ((galleryDone ? 1 : 0) - barCur) * Math.min(1, dt * 3.2);
        var be = barCur * barCur * (3 - 2 * barCur);
        barGroup.position.y = 1.16 - 0.9 * be;
        barGroup.rotation.z = 0.22 * be;
        barGroup.visible = be < 0.9;
        var exitReady = galleryDone && caseOpen;
        doorCur += ((exitReady ? 1 : 0) - doorCur) * Math.min(1, dt * 2.2);
        var de = doorCur * doorCur * (3 - 2 * doorCur);
        doorHinge.rotation.y = 1.12 * de;
        doorGlowMat.opacity = de * 0.48;
        doorLight.intensity = de * 1.05;

        // 香烟：上升 + 被气流吹斜
        var bend = 0.1 + ae * 0.2 + ce * 0.24 + ge * 0.1;
        for (var i = 0; i < smokePuffs.length; i++) {
          var sp = smokePuffs[i];
          var ph = (t * 0.16 + sp.phase) % 1;
          var rise = ph * 1.25;
          sp.mesh.position.set(
            -0.66 + Math.sin(t * 1.2 + i * 1.3) * 0.045 + bend * rise * rise,
            1.3 + rise,
            -4.25
          );
          var sc = 0.55 + ph * 1.1;
          sp.mesh.scale.set(sc, sc, 1);
          sp.mat.opacity = Math.sin(Math.PI * ph) * 0.34;
        }

        // 烛火与室内灯
        for (var ci = 0; ci < candles.length; ci++) {
          var cg = candles[ci];
          var fl = 0.92 + Math.sin(t * 9.2 + ci * 2.1) * 0.07 + Math.sin(t * 17.4 + ci) * 0.04;
          cg.userData.light.intensity = 0.62 * fl;
          cg.userData.flame.scale.set(0.7, 1.5 + Math.sin(t * 11 + ci) * 0.12, 0.7);
        }
        roomWarm.intensity = 1.38 + Math.sin(t * 1.25) * 0.045 + ce * 0.08;
        altarLight.intensity = 1.22 + Math.sin(t * 1.5 + 0.6) * 0.04 + ae * 0.1;
        shrineLight.intensity = 0.72 + Math.sin(t * 1.2 + 1.1) * 0.035 + ae * 0.1;
        auraMat.opacity = 0.22 + Math.sin(t * 1.7) * 0.04 + ae * 0.08;
        coldFill.intensity = 0.6 + Math.sin(t * 1.3 + 0.4) * 0.03;
        westFill.intensity = 0.5 + Math.sin(t * 1.1 + 2.0) * 0.025 + ge * 0.08;

        dust.userData.update(dt);
      });
    }
  };

  /* =====================================================================
   * SCENE B：t6_gallery 屋顶跑马廊（单线分支）
   * ===================================================================== */
  SCENES.t6_gallery = {
    bounds: { minX: -5.2, maxX: 5.2, minZ: -4.2, maxZ: 4.2 },
    spawn: { x: 0, z: 1.6, face: Math.PI },
    lighting: {
      hemiSky: 0x8ea3b8, hemiGround: 0x2a2520, hemiIntensity: 1.08,
      ambColor: 0x8090a4, ambIntensity: 0.46,
      dirColor: 0xa8c0d4, dirIntensity: 0.6,
      bg: 0x06070c, ringColor: GOLD_LIT
    },
    colliders: [
      { x: 0, z: -2.8, w: 7.3, d: 2.5 }   // 天窗开口（南沿 z=-1.55）
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;

      var floorMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.92 });
      var stoneMat = K.std(0x9a9488, { map: K.texLib.floorStone(), roughness: 0.95 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var iron = K.std(0x3a3a3c, { metalness: 0.45, roughness: 0.55, emissive: 0x0b0b0d, emissiveIntensity: 0.3 });
      var ropeMat = K.std(0xa8946a, { roughness: 0.92 });
      var innerWallMat = K.std(0x2a2119, { roughness: 0.95 });

      var glowTex = K.tex('nt_t6sp_glow', 128, 128, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(210,228,244,0.85)');
        g.addColorStop(0.5, 'rgba(150,180,208,0.32)');
        g.addColorStop(1, 'rgba(110,140,170,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
      var moonTex = K.tex('nt_t6sp_moon', 160, 160, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w * 0.5);
        g.addColorStop(0, 'rgba(196,220,240,0.85)');
        g.addColorStop(0.4, 'rgba(140,176,206,0.42)');
        g.addColorStop(1, 'rgba(90,120,150,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
      var dustGlassTex = K.tex('nt_t6sp_dustglass', 256, 256, function (c, w, h) {
        c.fillStyle = '#a9a290'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 160; i++) {
          c.fillStyle = 'rgba(' + (70 + Math.random() * 70) + ',' + (64 + Math.random() * 60) + ',' + (52 + Math.random() * 48) + ',' + (0.08 + Math.random() * 0.16) + ')';
          c.beginPath();
          c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 46, 5 + Math.random() * 20, Math.random() * Math.PI, 0, Math.PI * 2);
          c.fill();
        }
        for (var s = 0; s < 34; s++) {
          var sx = Math.random() * w, sy = Math.random() * h, len = 20 + Math.random() * 90;
          var gr = c.createLinearGradient(sx, sy, sx + len, sy + len * 0.24);
          gr.addColorStop(0, 'rgba(228,220,200,0)');
          gr.addColorStop(0.5, 'rgba(228,220,200,0.28)');
          gr.addColorStop(1, 'rgba(228,220,200,0)');
          c.strokeStyle = gr; c.lineWidth = 2 + Math.random() * 4;
          c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + len, sy + len * 0.24); c.stroke();
        }
        c.strokeStyle = 'rgba(40,34,28,0.5)'; c.lineWidth = 5;
        c.beginPath(); c.arc(w * 0.32, h * 0.4, 48, 0.3, Math.PI * 1.5); c.stroke();
        c.beginPath(); c.arc(w * 0.72, h * 0.62, 38, Math.PI * 0.9, Math.PI * 2.1); c.stroke();
      });

      /* ---------- 走道木地板（留出天窗开口） ---------- */
      // 南段整片
      var southFloor = K.ground(10.4, 5.8, floorMat);
      southFloor.position.set(0, 0, 1.3);
      W.add(southFloor);
      // 西 / 东 / 北窄条
      var westStrip = K.ground(1.6, 2.5, floorMat); westStrip.position.set(-4.4, 0, -2.85); W.add(westStrip);
      var eastStrip = K.ground(1.6, 2.5, floorMat); eastStrip.position.set(4.4, 0, -2.85); W.add(eastStrip);
      var northStrip = K.ground(10.4, 0.18, floorMat); northStrip.position.set(0, 0, -4.11); W.add(northStrip);

      // 天窗开口内壁（向下延伸的暗面）
      var holeS = K.plane(7.3, 1.3, innerWallMat); holeS.position.set(0, -1.25, -1.56); W.add(holeS);
      var holeW = K.plane(2.5, 1.3, innerWallMat); holeW.rotation.y = Math.PI / 2; holeW.position.set(-3.64, -1.25, -2.8); W.add(holeW);
      var holeE = K.plane(2.5, 1.3, innerWallMat); holeE.rotation.y = -Math.PI / 2; holeE.position.set(3.64, -1.25, -2.8); W.add(holeE);
      var holeN = K.plane(7.3, 1.3, innerWallMat); holeN.rotation.y = Math.PI; holeN.position.set(0, -1.25, -4.04); W.add(holeN);

      // 天窗木框
      var frameS = K.box(7.6, 0.14, 0.2, darkWood); frameS.position.set(0, 0, -1.56); W.add(frameS);
      var frameN = K.box(7.6, 0.14, 0.2, darkWood); frameN.position.set(0, 0, -4.04); W.add(frameN);
      var frameW = K.box(0.2, 0.14, 2.7, darkWood); frameW.position.set(-3.62, 0, -2.8); W.add(frameW);
      var frameE = K.box(0.2, 0.14, 2.7, darkWood); frameE.position.set(3.62, 0, -2.8); W.add(frameE);
      var frameTrimS = K.box(7.66, 0.04, 0.05, brass); frameTrimS.position.set(0, 0.14, -1.47); W.add(frameTrimS);

      /* ---------- 栏杆（天窗南沿） ---------- */
      var railPostsX = [-3.5, -2.1, -0.7, 0.7, 2.1, 3.5];
      for (var rpi = 0; rpi < railPostsX.length; rpi++) {
        var rp = K.box(0.09, 0.48, 0.09, darkWood);
        rp.position.set(railPostsX[rpi], 0.14, -1.44);
        W.add(rp);
        var rcap = K.box(0.13, 0.05, 0.13, brass);
        rcap.position.set(railPostsX[rpi], 0.62, -1.44);
        W.add(rcap);
      }
      var railTop = K.box(7.4, 0.07, 0.09, redWood); railTop.position.set(0, 0.6, -1.44); W.add(railTop);
      var railMid = K.box(7.4, 0.05, 0.06, darkWood); railMid.position.set(0, 0.34, -1.44); W.add(railMid);
      for (var bi = 0; bi < 18; bi++) {
        var bx = -3.4 + bi * 0.4;
        if (Math.abs(bx - (-0.7)) < 0.12 || Math.abs(bx - 0.7) < 0.12 || Math.abs(bx - 2.1) < 0.12 || Math.abs(bx - -2.1) < 0.12) continue;
        var bal = K.box(0.035, 0.42, 0.035, darkWood);
        bal.position.set(bx, 0.15, -1.44);
        W.add(bal);
      }

      /* ---------- 屋顶矮墙 / 南门 ---------- */
      var westParapet = K.box(0.26, 0.92, 8.4, stoneMat); westParapet.position.set(-5.2, 0, 0); W.add(westParapet);
      var eastParapet = K.box(0.26, 0.92, 8.4, stoneMat); eastParapet.position.set(5.2, 0, 0); W.add(eastParapet);
      var westCap = K.box(0.34, 0.08, 8.44, darkWood); westCap.position.set(-5.2, 0.92, 0); W.add(westCap);
      var eastCap = K.box(0.34, 0.08, 8.44, darkWood); eastCap.position.set(5.2, 0.92, 0); W.add(eastCap);
      var northParapet = K.box(10.6, 0.78, 0.26, stoneMat); northParapet.position.set(0, 0, -4.2); W.add(northParapet);
      var northCap = K.box(10.64, 0.08, 0.34, darkWood); northCap.position.set(0, 0.78, -4.2); W.add(northCap);

      // 南侧矮墙 +「祖师堂」门洞
      var southL = K.box(4.1, 1.05, 0.24, plasterMat); southL.position.set(-3.0, 0, 4.2); W.add(southL);
      var southR = K.box(4.1, 1.05, 0.24, plasterMat); southR.position.set(3.0, 0, 4.2); W.add(southR);
      var southCapL = K.box(4.1, 0.07, 0.3, darkWood); southCapL.position.set(-3.0, 1.05, 4.2); W.add(southCapL);
      var southCapR = K.box(4.1, 0.07, 0.3, darkWood); southCapR.position.set(3.0, 1.05, 4.2); W.add(southCapR);
      var jambL = K.box(0.18, 1.9, 0.34, darkWood); jambL.position.set(-0.98, 0, 4.06); W.add(jambL);
      var jambR = K.box(0.18, 1.9, 0.34, darkWood); jambR.position.set(0.98, 0, 4.06); W.add(jambR);
      var threshold = K.box(1.9, 0.05, 0.34, darkWood); threshold.position.set(0, 0, 4.06); W.add(threshold);

      var backSignGroup = new T.Group();
      backSignGroup.position.set(0.92, 1.22, 4.24);
      var backBoard = K.box(0.42, 0.94, 0.05, darkWood); backBoard.position.set(0, -0.46, 0); backSignGroup.add(backBoard);
      var backSign = K.plane(0.34, 0.84, K.std(0xffffff, {
        map: K.textTex('nt_t6sp_backsign', '祖师堂', {
          w: 128, h: 256, bg: '#1c1110', color: '#e7c66a', fontSize: 50, vertical: true,
          border: '#8a6a2a', borderWidth: 4, font: FONT
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      backSign.position.set(0, 0.01, 0.034);
      backSignGroup.add(backSign);
      W.add(backSignGroup);

      // 屋面月光光斑
      var moonPoolMat = K.basic(0x9fc0dc, { map: moonTex, transparent: true, opacity: 0.3, depthWrite: false });
      var moonPool = new T.Mesh(new T.PlaneGeometry(3.0, 2.6), moonPoolMat);
      moonPool.rotation.x = -Math.PI / 2;
      moonPool.position.set(3.2, 0.022, 1.6);
      W.add(moonPool);

      /* ---------- 天窗玻璃盖（带厚灰，可掀开） ---------- */
      var panePivot = new T.Group();
      panePivot.position.set(0, 0.16, -4.0);
      W.add(panePivot);
      var paneMat = K.std(0xb8b4a4, {
        map: dustGlassTex, roughness: 0.88, metalness: 0.05,
        transparent: true, opacity: 0.78, depthWrite: false,
        emissive: 0x1c1b18, emissiveIntensity: 0.25, side: T.DoubleSide
      });
      var paneMesh = K.ground(7.16, 2.42, paneMat);
      paneMesh.position.set(0, 0, 1.2);
      panePivot.add(paneMesh);
      var mullions = [];
      for (var mi = 0; mi < 3; mi++) {
        var mx = -1.8 + mi * 1.8;
        var mull = K.box(0.08, 0.06, 2.42, redWood);
        mull.position.set(mx, -0.03, 1.2);
        panePivot.add(mull); mullions.push(mull);
      }
      var mullS = K.box(7.16, 0.06, 0.08, redWood);
      mullS.position.set(0, -0.03, 1.2);
      panePivot.add(mullS); mullions.push(mullS);
      // 玻璃上厚灰层
      var hazeMat = K.basic(0xb8ad96, { transparent: true, opacity: 0.14, depthWrite: false });
      var haze = new T.Mesh(new T.PlaneGeometry(7.1, 2.3), hazeMat);
      haze.rotation.x = -Math.PI / 2;
      haze.position.set(0, 0.02, 1.2);
      panePivot.add(haze);

      /* ---------- 天窗插销（o_t6sp_bar，p6_3） ---------- */
      var barGroup = new T.Group();
      barGroup.position.set(-2.6, 0.16, -1.52);
      W.add(barGroup);
      var barPlate = K.box(0.72, 0.06, 0.25, iron); barGroup.add(barPlate);
      var barLatchPivot = new T.Group();
      barLatchPivot.position.set(-0.28, 0.06, 0);
      barGroup.add(barLatchPivot);
      var latchBar = K.box(0.62, 0.07, 0.08, K.std(0x5a5a5e, { metalness: 0.5, roughness: 0.5, emissive: 0x0e0e10, emissiveIntensity: 0.3 }));
      barLatchPivot.add(latchBar);
      var latchGrip = K.box(0.2, 0.1, 0.16, brass); latchGrip.position.set(0.4, 0.01, 0.12); barLatchPivot.add(latchGrip);
      var latchRing = new T.Mesh(new T.TorusGeometry(0.08, 0.02, 6, 12), brass);
      latchRing.rotation.x = Math.PI / 2;
      latchRing.position.set(0.52, 0.05, 0.18);
      latchRing.position.set(0.62, 0.04, 0.05);
      barLatchPivot.add(latchRing);
      var barRust = K.box(0.5, 0.035, 0.12, K.std(0x6a4a2a, { roughness: 0.8 })); barRust.position.set(-0.06, 0.06, 0.02); barGroup.add(barRust);
      ctx.reg('o_t6sp_bar', barGroup, { anchor: [-2.6, 1.0, -1.25], radius: 2.1 });

      /* ---------- 门闩绳（o_t6sp_rope） ---------- */
      var ropeGroup = new T.Group();
      ropeGroup.position.set(2.7, 0.14, -1.52);
      W.add(ropeGroup);
      var ropeRing = new T.Mesh(new T.TorusGeometry(0.1, 0.022, 6, 14), iron);
      ropeRing.rotation.x = Math.PI / 2;
      ropeRing.position.set(0, 0.02, 0.02);
      ropeGroup.add(ropeRing);
      var ropePost = K.box(0.1, 0.3, 0.1, darkWood); ropePost.position.set(0.24, 0, 0); ropeGroup.add(ropePost);
      var ropeSeg = K.cyl(0.028, 0.028, 1.85, ropeMat, 7);
      ropeSeg.position.set(0, -1.82, -0.2);
      ropeSeg.rotation.x = 0.12;
      ropeGroup.add(ropeSeg);
      var ropeKnot = K.sphere(0.07, ropeMat, 8);
      ropeKnot.position.set(0, 0.18, 0.02);
      ropeGroup.add(ropeKnot);
      var ropeKnot2 = K.sphere(0.06, ropeMat, 8);
      ropeKnot2.position.set(0, -0.9, -0.12);
      ropeGroup.add(ropeKnot2);
      var ropeTag = K.plane(0.26, 0.16, K.std(0xffffff, {
        map: K.textTex('nt_t6sp_ropetag', '门闩', {
          w: 128, h: 80, bg: '#c9b78f', color: '#3a1c12', fontSize: 40,
          border: '#7a5a2a', borderWidth: 3, font: FONT
        }),
        roughness: 0.9, emissive: 0x1c160c, emissiveIntensity: 0.35
      }));
      ropeTag.position.set(0, 0.34, 0.14);
      ropeGroup.add(ropeTag);
      ctx.reg('o_t6sp_rope', ropeGroup, { anchor: [2.7, 1.05, -1.28], radius: 2.0 });

      /* ---------- 俯瞰戏台（中央天窗下的微缩戏楼） ---------- */
      var viewGroup = new T.Group();
      viewGroup.position.set(0, 0, -0.95);
      W.add(viewGroup);
      var viewFocus = K.box(0.9, 0.05, 0.08, brass);
      viewFocus.position.set(0, 0.68, -0.49);
      viewGroup.add(viewFocus);
      var viewTag = K.plane(0.52, 0.24, K.std(0xffffff, {
        map: K.textTex('nt_t6sp_viewtag', '俯瞰戏台', {
          w: 192, h: 88, bg: '#1c1110', color: '#e7c66a', fontSize: 40, pad: 6,
          border: '#8a6a2a', borderWidth: 4, font: FONT
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      viewTag.position.set(0, 0.7, -0.48);
      viewGroup.add(viewTag);
      ctx.reg('o_t6sp_view', viewGroup, { anchor: [0, 0.35, 0.0], radius: 2.4 });

      var theatre = new T.Group();
      W.add(theatre);
      var stagePlankMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.9 });
      // 下层戏楼地面（深色）
      var lowerFloor = K.ground(7.2, 2.5, K.std(0xffffff, { map: K.texLib.floorStone(), roughness: 0.95 }));
      lowerFloor.material.color.setHex(0x6a6258);
      lowerFloor.position.set(0, -1.25, -2.8);
      theatre.add(lowerFloor);
      // 戏台台面
      var stageBox = K.box(7.0, 0.26, 1.04, stagePlankMat);
      stageBox.position.set(0, -1.24, -3.5);
      theatre.add(stageBox);
      var stageCarpet = K.ground(5.4, 0.82, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.94 }));
      stageCarpet.position.set(0, -0.972, -3.48);
      theatre.add(stageCarpet);
      var stageEdge = K.box(7.04, 0.07, 0.06, redWood);
      stageEdge.position.set(0, -1.11, -2.99);
      theatre.add(stageEdge);
      var stageEdgeTrim = K.box(7.06, 0.035, 0.03, brass);
      stageEdgeTrim.position.set(0, -1.06, -2.955);
      theatre.add(stageEdgeTrim);
      // 守旧大幕（半透双层布片）
      var backCurtain = K.curtainRig({ w: 6.9, h: 0.95, layers: 2, segX: 14, segY: 6 });
      backCurtain.position.set(0, -0.98, -3.94);
      theatre.add(backCurtain);
      var curtainValance = K.box(6.98, 0.1, 0.08, brass);
      curtainValance.position.set(0, -0.1, -3.86);
      theatre.add(curtainValance);
      var stagePlaque = K.plane(0.95, 0.26, K.std(0xffffff, {
        map: K.textTex('nt_t6sp_stageplaque', '目连救母', {
          w: 256, h: 78, bg: '#3a0f0c', color: '#f0cf7a', fontSize: 46,
          border: '#c9a24a', borderWidth: 4, font: FONT
        }),
        roughness: 0.82, emissive: 0x2a1c0a, emissiveIntensity: 0.42
      }));
      stagePlaque.position.set(0, -0.66, -3.83);
      theatre.add(stagePlaque);
      // 侧幕片
      var sideCurtainMat = K.std(0xffffff, { map: K.texLib.curtainVelvet(), roughness: 0.94, emissive: 0x1e0605, emissiveIntensity: 0.4 });
      var sideCurtainL = K.plane(0.62, 0.98, sideCurtainMat);
      sideCurtainL.position.set(-3.24, -0.98, -3.06);
      theatre.add(sideCurtainL);
      var sideCurtainR = K.plane(0.62, 0.98, sideCurtainMat);
      sideCurtainR.position.set(3.24, -0.98, -3.06);
      theatre.add(sideCurtainR);

      // 四把太师椅（最前排空椅，椅背刻“天字四号”）
      var chairXs = [-1.05, -0.35, 0.35, 1.05];
      var chairRowZ = -2.86;
      var tagTex = K.textTex('nt_t6sp_seattag', '天字四号', {
        w: 192, h: 72, bg: '#d9c9a2', color: '#3a1410', fontSize: 40,
        border: '#7a1a14', borderWidth: 3, font: FONT
      });
      var tagMat = K.std(0xffffff, { map: tagTex, roughness: 0.9, emissive: 0x2a2214, emissiveIntensity: 0.55 });
      var chairWood = K.std(0x8a1e16, { roughness: 0.6, metalness: 0.05, emissive: 0x280806, emissiveIntensity: 0.42 });
      var chairTrim = K.std(GOLD, { metalness: 0.5, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.4 });
      var chairGlowMats = [];
      for (var chi = 0; chi < chairXs.length; chi++) {
        var cg = new T.Group();
        cg.position.set(chairXs[chi], -1.18, chairRowZ);
        cg.scale.set(1.22, 1.22, 1.22);
        theatre.add(cg);
        var seat = K.box(0.26, 0.05, 0.24, chairWood); seat.position.set(0, 0.17, 0); cg.add(seat);
        var legFL = K.box(0.035, 0.17, 0.035, chairWood); legFL.position.set(-0.11, 0, -0.1); cg.add(legFL);
        var legFR = K.box(0.035, 0.17, 0.035, chairWood); legFR.position.set(0.11, 0, -0.1); cg.add(legFR);
        var legBL = K.box(0.035, 0.17, 0.035, chairWood); legBL.position.set(-0.11, 0, 0.1); cg.add(legBL);
        var legBR = K.box(0.035, 0.17, 0.035, chairWood); legBR.position.set(0.11, 0, 0.1); cg.add(legBR);
        var backPostL = K.box(0.035, 0.46, 0.035, chairWood); backPostL.position.set(-0.11, 0.16, 0.1); cg.add(backPostL);
        var backPostR = K.box(0.035, 0.46, 0.035, chairWood); backPostR.position.set(0.11, 0.16, 0.1); cg.add(backPostR);
        var backTop = K.box(0.28, 0.1, 0.04, chairTrim); backTop.position.set(0, 0.58, 0.1); cg.add(backTop);
        var armL = K.box(0.04, 0.04, 0.22, chairWood); armL.position.set(-0.12, 0.34, 0); cg.add(armL);
        var armR = K.box(0.04, 0.04, 0.22, chairWood); armR.position.set(0.12, 0.34, 0); cg.add(armR);
        var tag = K.plane(0.24, 0.09, tagMat);
        tag.position.set(0, 0.42, 0.118);
        cg.add(tag);
        var cglowMat = K.basic(0x9fc6e8, { map: glowTex, transparent: true, opacity: 0.1, depthWrite: false });
        var cglow = new T.Mesh(new T.PlaneGeometry(0.66, 0.66), cglowMat);
        cglow.rotation.x = -Math.PI / 2; cglow.position.set(0, 0.02, -0.02);
        cg.add(cglow);
        chairGlowMats.push(cglowMat);
      }

      // 纸扎看客（四排，最前排中间四座留给空椅）
      var faceMat = K.std(0xfbf4e6, { roughness: 0.88, emissive: 0xfff2dd, emissiveIntensity: 0.4 });
      var bodyMats = [
        K.std(0xc8b694, { roughness: 0.94, emissive: 0x1c1810, emissiveIntensity: 0.36 }),
        K.std(0x9a463a, { roughness: 0.92, emissive: 0x1c0c0a, emissiveIntensity: 0.36 }),
        K.std(0xaba598, { roughness: 0.94, emissive: 0x181816, emissiveIntensity: 0.36 })
      ];
      var hairMat = K.std(0x181412, { roughness: 0.95 });
      var seatXs = [-2.45, -1.75, -1.05, -0.35, 0.35, 1.05, 1.75, 2.45];
      var rowZs = [-2.84, -2.48, -2.12, -1.76];
      var effigyGroups = [];
      for (var ri = 0; ri < rowZs.length; ri++) {
        var rz = rowZs[ri];
        var bench = K.box(5.9, 0.07, 0.22, K.std(0x3a2a1c, { roughness: 0.88 }));
        bench.position.set(0, -1.25, rz + 0.02);
        theatre.add(bench);
        for (var ei = 0; ei < seatXs.length; ei++) {
          var ex = seatXs[ei];
          if (ri === 0 && ei >= 2 && ei <= 5) continue;
          var fig = new T.Group();
          fig.position.set(ex, -1.18, rz);
          fig.scale.set(1.22, 1.22, 1.22);
          theatre.add(fig);
          var body = K.cyl(0.07, 0.105, 0.2, bodyMats[(ri + ei) % bodyMats.length], 8);
          body.position.y = 0.02;
          fig.add(body);
          var armL = K.cyl(0.025, 0.032, 0.16, bodyMats[(ri + ei) % bodyMats.length], 6);
          armL.position.set(-0.085, 0.07, 0.01); armL.rotation.z = 0.28; fig.add(armL);
          var armR = armL.clone();
          armR.position.x = 0.085; armR.rotation.z = -0.28; fig.add(armR);
          var collar = K.cyl(0.05, 0.06, 0.035, K.std(0xa8231d, { roughness: 0.86, emissive: 0x2a0605, emissiveIntensity: 0.35 }), 8);
          collar.position.y = 0.2; fig.add(collar);
          var head = K.sphere(0.088, faceMat, 10);
          head.position.y = 0.285; fig.add(head);
          var hair = K.sphere(0.086, hairMat, 10);
          hair.scale.set(1.03, 0.6, 1.03);
          hair.position.set(0, 0.335, -0.015); fig.add(hair);
          effigyGroups.push({ group: fig, phase: ri * 0.9 + ei * 0.55 });
        }
      }

      // 戏楼底部暗影与灯光
      var dioBeamMat = K.basic(0xc4dcf2, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var dioBeam = new T.Mesh(new T.PlaneGeometry(6.9, 2.25), dioBeamMat);
      dioBeam.rotation.x = -Math.PI / 2;
      dioBeam.position.set(0, -0.82, -2.82);
      theatre.add(dioBeam);
      var dioramaWarm = new T.PointLight(0xffb463, 0.4, 7, 1.7);
      dioramaWarm.position.set(0, -0.35, -3.0);
      W.add(dioramaWarm);
      var orbitLight = new T.PointLight(0xdcecff, 0.45, 14, 1.6);
      orbitLight.position.set(0, 1.9, -2.55);
      W.add(orbitLight);

      /* ---------- 灯光 ---------- */
      var coldFill = new T.PointLight(0x7f9ab4, 0.6, 11, 1.7);
      coldFill.position.set(0, 2.0, 1.8);
      W.add(coldFill);
      var roofMoon = new T.PointLight(0x9fc0dc, 0.5, 8, 1.8);
      roofMoon.position.set(3.0, 1.7, 1.4);
      W.add(roofMoon);
      var doorWarm = new T.PointLight(0xffb463, 0.42, 6, 1.8);
      doorWarm.position.set(0.4, 1.5, 3.2);
      W.add(doorWarm);

      /* ---------- 夜风微尘 ---------- */
      var dust = K.particles({
        count: 42, mode: 'dust', color: 0xc8d6e2, size: 0.03, opacity: 0.15,
        area: { x: 0, z: 0, y: 2.0, w: 8.5, d: 6.5, h: 2.0 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var barDone = false;
      var openCur = 0, latchCur = 0;
      var paneAxis0 = 0;

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        barDone = !!(fl.t6_gallery_done || so.p6_3);
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        openCur += ((barDone ? 1 : 0) - openCur) * Math.min(1, dt * 1.9);
        latchCur += ((barDone ? 1 : 0) - latchCur) * Math.min(1, dt * 3.4);
        var oe = openCur * openCur * (3 - 2 * openCur);
        var le = latchCur * latchCur * (3 - 2 * latchCur);

        // 插销扳起
        barLatchPivot.rotation.y = -1.15 * le;
        barGroup.position.y = 0.16 + le * 0.02;

        // 玻璃盖掀起 + 灰尘退去
        panePivot.rotation.x = -1.36 * oe;
        paneMat.opacity = 0.78 - oe * 0.66;
        paneMat.emissiveIntensity = 0.25 + oe * 0.1;
        hazeMat.opacity = 0.14 * (1 - oe);
        haze.visible = oe < 0.96;
        for (var mi = 0; mi < mullions.length; mi++) mullions[mi].visible = oe < 0.9;
        paneMesh.visible = oe < 0.97;

        // 俯瞰光照与纸扎看客白脸
        orbitLight.intensity = 0.45 + oe * (2.25 + Math.sin(t * 2.1) * 0.1);
        dioramaWarm.intensity = 0.4 + oe * 0.45;
        dioBeamMat.opacity = oe * (0.34 + Math.sin(t * 1.6) * 0.03);
        faceMat.emissiveIntensity = 0.4 + oe * (1.55 + Math.sin(t * 1.8) * 0.08);
        for (var ci = 0; ci < chairGlowMats.length; ci++) {
          chairGlowMats[ci].opacity = 0.08 + oe * (0.46 + Math.sin(t * 2.4 + ci * 0.7) * 0.05);
        }
        // 大幕随风
        backCurtain.userData.update(dt, t, 0.55 + oe * 1.9);
        backCurtain.userData.setGlow(0.35 + oe * 0.45);
        // 纸人极轻微起伏（无风自动的纸扎感）
        for (var fi = 0; fi < effigyGroups.length; fi++) {
          var eg = effigyGroups[fi];
          eg.group.rotation.z = Math.sin(t * 0.9 + eg.phase) * 0.025 * (0.4 + oe);
        }
        // 门闩绳微摆
        ropeGroup.rotation.z = Math.sin(t * 1.35) * 0.03 + oe * Math.sin(t * 2.7) * 0.045;

        // 室外冷光与门口暖光
        coldFill.intensity = 0.6 + oe * 0.06 + Math.sin(t * 1.3) * 0.025;
        roofMoon.intensity = 0.5 + Math.sin(t * 1.1 + 0.8) * 0.03;
        doorWarm.intensity = 0.42 + Math.sin(t * 1.6 + 0.3) * 0.03;
        moonPoolMat.opacity = 0.28 + Math.sin(t * 1.2) * 0.035;

        dust.userData.update(dt);
      });
    }
  };
})(window);
