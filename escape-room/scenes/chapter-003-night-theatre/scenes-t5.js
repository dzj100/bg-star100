/**
 * scenes-t5.js — T4 乐池琴房（t5）程序化场景（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t5
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;
  var MOON = 0x8ea6b2;
  var FONT = '"KaiTi","STKaiti",serif';

  SCENES.t5 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 3.9, face: Math.PI },
    lighting: {
      hemiSky: 0x8a7a68, hemiGround: 0x2a201a, hemiIntensity: 0.96,
      ambColor: 0x9c8c78, ambIntensity: 0.36,
      dirColor: 0x9cb0c0, dirIntensity: 0.46,
      bg: 0x0a0807, ringColor: GOLD_LIT
    },
    colliders: [
      { x: -1.2, z: -4.95, w: 3.0, d: 0.85 },    // 乐器架
      { x: -4.9, z: -4.4, w: 0.95, d: 0.65 },    // 座次牌木座
      { x: 2.7, z: -4.35, w: 1.2, d: 0.95 },     // 留声机桌
      { x: 1.6, z: -1.2, w: 0.7, d: 0.55 }       // 谱架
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
      var brassBright = K.std(0xd4ac52, { metalness: 0.7, roughness: 0.3, emissive: 0x3a2808, emissiveIntensity: 0.45 });
      var iron = K.std(0x3a3a3c, { metalness: 0.45, roughness: 0.55, emissive: 0x0b0b0d, emissiveIntensity: 0.3 });
      var paperMat = K.std(0xd8c7a2, { roughness: 0.92 });
      var drumSkin = K.std(0xe6d8b8, { roughness: 0.72, emissive: 0x1c170e, emissiveIntensity: 0.3 });

      // 径向光晕贴图
      var glowTex = K.tex('nt_t5_glow', 128, 128, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,214,140,0.95)');
        g.addColorStop(0.45, 'rgba(255,176,90,0.42)');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });

      /* ---------- 地面 / 墙体 ---------- */
      W.add(K.ground(13, 11, floorMat));
      var runner = K.ground(2.4, 7.6, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      runner.position.set(0, 0.014, 0.2);
      W.add(runner);

      var north = K.box(13.3, WALL_H, 0.24, plasterMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, latticeMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, plasterMat); east.position.set(6.5, 0, 0); W.add(east);

      // 南侧矮墙 +「衣箱库」门洞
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
        map: K.textTex('nt_t5_backsign', '衣箱库', {
          w: 128, h: 256, bg: '#1c1110', color: '#e7c66a', fontSize: 50, vertical: true,
          border: '#8a6a2a', borderWidth: 4, font: FONT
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

      // 北墙木格窗棂与顶梁
      var latticeBack = K.plane(4.6, 2.4, K.std(0xffffff, {
        map: K.texLib.wallLattice(), roughness: 0.9, transparent: true, opacity: 0.4
      }));
      latticeBack.position.set(-3.6, 0.32, -5.37);
      W.add(latticeBack);
      var beam1 = K.box(13.0, 0.14, 0.18, darkWood); beam1.position.set(0, 2.56, -2.4); W.add(beam1);
      var beam2 = K.box(13.0, 0.14, 0.18, darkWood); beam2.position.set(0, 2.56, 0.4); W.add(beam2);

      // 北墙戏班告示 / 工尺谱散页装饰
      var notesTex = K.tex('nt_t5_wallnotes', 220, 280, function (c, w, h) {
        c.fillStyle = '#d9c9a6'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 50; i++) {
          c.fillStyle = 'rgba(110,82,48,' + Math.random() * 0.12 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 3);
        }
        c.strokeStyle = '#7a1a14'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#5a1812'; c.font = '700 26px ' + FONT; c.textAlign = 'center';
        c.fillText('工尺谱', w / 2, 48);
        c.fillStyle = '#2e1c12'; c.font = '700 22px ' + FONT;
        var rows = ['上尺工六五', '乙四合四上', '尺工六五乙', '合四上尺工'];
        for (var r = 0; r < rows.length; r++) c.fillText(rows[r], w / 2, 94 + r * 42);
      });
      var wallSheet = K.plane(0.62, 0.8, K.std(0xffffff, { map: notesTex, roughness: 0.9, emissive: 0x1c150c, emissiveIntensity: 0.45 }));
      wallSheet.position.set(-3.1, 0.95, -5.36);
      W.add(wallSheet);

      /* ---------- 乐师座次牌（西北角） ---------- */
      var seatsGroup = new T.Group();
      seatsGroup.position.set(-4.9, 0, -4.4);
      W.add(seatsGroup);
      var ssBase = K.box(0.9, 0.12, 0.52, redWood); seatsGroup.add(ssBase);
      var ssBaseTop = K.box(0.96, 0.04, 0.58, darkWood); ssBaseTop.position.y = 0.12; seatsGroup.add(ssBaseTop);
      var ssPost = K.box(0.12, 0.62, 0.12, darkWood); ssPost.position.set(0, 0.14, -0.08); seatsGroup.add(ssPost);
      var ssBoard = K.box(0.96, 1.1, 0.08, redWood); ssBoard.position.set(0, 0.5, 0); seatsGroup.add(ssBoard);
      var ssFrameL = K.box(0.07, 1.1, 0.1, brass); ssFrameL.position.set(-0.46, 0.5, 0.01); seatsGroup.add(ssFrameL);
      var ssFrameR = K.box(0.07, 1.1, 0.1, brass); ssFrameR.position.set(0.46, 0.5, 0.01); seatsGroup.add(ssFrameR);
      var ssTex = K.tex('nt_t5_seats', 256, 300, function (c, w, h) {
        c.fillStyle = '#20130f'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#c9a24a'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#f0cf7a'; c.font = '700 38px ' + FONT; c.textAlign = 'center';
        c.fillText('乐师座次', w / 2, 54);
        c.strokeStyle = 'rgba(201,162,74,0.55)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(36, 72); c.lineTo(w - 36, 72); c.stroke();
        c.fillStyle = '#e8d6ac'; c.font = '700 29px ' + FONT;
        var lines = ['文场 · 左：京胡', '文场 · 右：月琴', '武场 · 左：唢呐', '武场 · 后：堂鼓'];
        for (var i = 0; i < lines.length; i++) c.fillText(lines[i], w / 2, 116 + i * 46);
      });
      var ssFace = K.plane(0.82, 0.98, K.std(0xffffff, {
        map: ssTex, roughness: 0.86, emissive: 0x241708, emissiveIntensity: 0.58
      }));
      ssFace.position.set(0, 0.56, 0.045);
      seatsGroup.add(ssFace);
      var ssShadow = K.blobShadow(1.25, 0.8, 0.32); seatsGroup.add(ssShadow);
      ctx.reg('o_t5_seats', seatsGroup, { anchor: [-4.9, 1.15, -3.5], radius: 2.1 });

      /* ---------- 乐器架（北墙中段西） ---------- */
      var rackGroup = new T.Group();
      rackGroup.position.set(-1.2, 0, -4.95);
      W.add(rackGroup);
      var rkBack = K.box(2.86, 1.7, 0.12, redWood); rkBack.position.y = 0.38; rackGroup.add(rkBack);
      var rkBase = K.box(3.04, 0.24, 0.64, darkWood); rackGroup.add(rkBase);
      var rkTop = K.box(3.1, 0.14, 0.42, darkWood); rkTop.position.y = 2.08; rackGroup.add(rkTop);
      var rkPostL = K.box(0.14, 2.16, 0.34, darkWood); rkPostL.position.set(-1.45, 0, 0.08); rackGroup.add(rkPostL);
      var rkPostR = K.box(0.14, 2.16, 0.34, darkWood); rkPostR.position.set(1.45, 0, 0.08); rackGroup.add(rkPostR);
      var rkShelf = K.box(2.76, 0.08, 0.38, darkWood); rkShelf.position.set(0, 0.55, 0.1); rackGroup.add(rkShelf);
      var rkTrim = K.box(2.9, 0.05, 0.05, brass); rkTrim.position.set(0, 1.98, 0.24); rackGroup.add(rkTrim);
      var slotDefs = [
        { id: 'wenL', label: '文场 · 左', x: -1.05 },
        { id: 'wenR', label: '文场 · 右', x: -0.35 },
        { id: 'wuL', label: '武场 · 左', x: 0.35 },
        { id: 'wuB', label: '武场 · 后', x: 1.05 }
      ];
      for (var si = 0; si < slotDefs.length; si++) {
        var sd = slotDefs[si];
        var slotPlate = K.plane(0.56, 0.18, K.std(0xffffff, {
          map: K.textTex('nt_t5_slot_' + sd.id, sd.label, {
            w: 180, h: 58, bg: '#1c1110', color: '#e7c66a', fontSize: 30,
            border: '#8a6a2a', borderWidth: 3, font: FONT
          }),
          roughness: 0.85, emissive: 0x201408, emissiveIntensity: 0.6
        }));
        slotPlate.position.set(sd.x, 0.65, 0.255);
        rackGroup.add(slotPlate);
      }
      // 暗屉 + 鎏金锣槌
      var drawerGroup = new T.Group();
      drawerGroup.position.set(0, 0.05, 0.02);
      rackGroup.add(drawerGroup);
      var drFront = K.box(0.94, 0.2, 0.05, redWood); drawerGroup.add(drFront);
      var drTrim = K.box(0.82, 0.06, 0.03, brass); drTrim.position.set(0, 0.07, 0.034); drawerGroup.add(drTrim);
      var drKnob = K.sphere(0.035, brass, 8); drKnob.position.set(0, 0.11, 0.055); drawerGroup.add(drKnob);
      var drTray = K.box(0.88, 0.1, 0.46, K.std(0x5c1410, { roughness: 0.88, emissive: 0x1c0504, emissiveIntensity: 0.3 }));
      drTray.position.set(0, 0.01, -0.25); drawerGroup.add(drTray);
      var luochuiGroup = new T.Group();
      luochuiGroup.position.set(0, 0.11, -0.12);
      drawerGroup.add(luochuiGroup);
      var lcHandle = K.cyl(0.018, 0.022, 0.4, darkWood, 8);
      lcHandle.rotation.z = Math.PI / 2; lcHandle.position.set(-0.05, 0.03, 0); luochuiGroup.add(lcHandle);
      var lcHead = K.cyl(0.075, 0.065, 0.17, brassBright, 12);
      lcHead.rotation.z = Math.PI / 2; lcHead.position.set(0.17, -0.045, 0); luochuiGroup.add(lcHead);
      var lcBand = K.cyl(0.04, 0.04, 0.04, brass, 10);
      lcBand.rotation.z = Math.PI / 2; lcBand.position.set(0.07, -0.01, 0); luochuiGroup.add(lcBand);
      var lcTassel = K.cyl(0.03, 0.012, 0.16, K.std(0xb3261e, { roughness: 0.8, emissive: 0x3a0806, emissiveIntensity: 0.4 }), 8);
      lcTassel.rotation.z = Math.PI / 2; lcTassel.position.set(-0.27, 0.03, 0); luochuiGroup.add(lcTassel);
      var drGlowMat = K.basic(0xffd68a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var drGlow = new T.Mesh(new T.PlaneGeometry(1.1, 0.75), drGlowMat);
      drGlow.rotation.x = -Math.PI / 2; drGlow.position.set(0, 0.32, 0.1); rackGroup.add(drGlow);
      var drLight = new T.PointLight(CANDLE, 0, 4.2, 1.8);
      drLight.position.set(-1.2, 1.2, -4.25); W.add(drLight);

      /* ---------- 乐器（散落 / 挂架两套） ---------- */
      var instWood = K.std(0x6a4326, { roughness: 0.58, metalness: 0.05, emissive: 0x24160c, emissiveIntensity: 0.45 });
      var instBamboo = K.std(0x9a7438, { roughness: 0.55, metalness: 0.05, emissive: 0x281a0a, emissiveIntensity: 0.45 });
      function makeJinghu() {
        var g = new T.Group();
        var neck = K.cyl(0.022, 0.026, 0.62, instWood, 8); g.add(neck);
        var sb = K.cyl(0.082, 0.082, 0.13, redWood, 12);
        sb.rotation.x = Math.PI / 2; sb.position.set(0, 0.27, 0.01); g.add(sb);
        var sbFront = new T.Mesh(new T.CircleGeometry(0.072, 14), K.std(0xe6d6b4, { roughness: 0.7, emissive: 0x1c150c, emissiveIntensity: 0.3 }));
        sbFront.position.set(0, 0.27, 0.082); g.add(sbFront);
        var peg1 = K.box(0.11, 0.026, 0.026, darkWood); peg1.position.set(0.03, 0.58, 0); g.add(peg1);
        var peg2 = K.box(0.11, 0.026, 0.026, darkWood); peg2.position.set(-0.03, 0.52, 0); g.add(peg2);
        var bow = K.box(0.012, 0.5, 0.012, instBamboo); bow.position.set(0.1, 0.16, 0.03); bow.rotation.z = -0.18; g.add(bow);
        return g;
      }
      function makeYueqin() {
        var g = new T.Group();
        var body = K.cyl(0.175, 0.175, 0.07, redWood, 16);
        body.rotation.x = Math.PI / 2; body.position.set(0, 0.25, 0); g.add(body);
        var bodyFace = new T.Mesh(new T.CircleGeometry(0.15, 16), K.std(0xd8c39c, { roughness: 0.7, emissive: 0x1c150c, emissiveIntensity: 0.28 }));
        bodyFace.position.set(0, 0.25, 0.04); g.add(bodyFace);
        var rim = new T.Mesh(new T.TorusGeometry(0.17, 0.014, 6, 18), darkWood);
        rim.position.set(0, 0.25, 0.02); g.add(rim);
        var neck = K.box(0.055, 0.34, 0.04, instWood); neck.position.set(0, 0.38, 0); g.add(neck);
        var head = K.box(0.09, 0.1, 0.045, darkWood); head.position.set(0, 0.7, 0); g.add(head);
        for (var i = 0; i < 4; i++) {
          var peg = K.box(0.03, 0.03, 0.12, brass);
          peg.position.set((i < 2 ? -0.06 : 0.06), 0.72 + (i % 2) * 0.05, 0); g.add(peg);
        }
        return g;
      }
      function makeSuona() {
        var g = new T.Group();
        var tube = K.cyl(0.02, 0.034, 0.34, instWood, 8); g.add(tube);
        var ring = K.cyl(0.036, 0.036, 0.03, brass, 8); ring.position.y = 0.1; g.add(ring);
        var bell = K.cyl(0.098, 0.034, 0.15, brassBright, 12); bell.position.y = 0.34; g.add(bell);
        var mouth = K.cyl(0.012, 0.012, 0.05, bambooMat(), 6); mouth.position.y = -0.05; g.add(mouth);
        function bambooMat() { return K.std(0x9a8a4a, { roughness: 0.6 }); }
        return g;
      }
      function makeTanggu() {
        var g = new T.Group();
        var drum = K.cyl(0.24, 0.24, 0.22, lacquer, 16); drum.position.y = 0.14; g.add(drum);
        var skin = K.cyl(0.228, 0.228, 0.018, drumSkin, 16); skin.position.y = 0.36; g.add(skin);
        for (var i = 0; i < 10; i++) {
          var a = (i / 10) * Math.PI * 2;
          var stud = K.sphere(0.016, brass, 6);
          stud.position.set(Math.cos(a) * 0.24, 0.35, Math.sin(a) * 0.24);
          g.add(stud);
        }
        var legL = K.box(0.05, 0.16, 0.16, darkWood); legL.position.set(-0.2, 0, 0); g.add(legL);
        var legR = K.box(0.05, 0.16, 0.16, darkWood); legR.position.set(0.2, 0, 0); g.add(legR);
        return g;
      }
      var makers = { jinghu: makeJinghu, yueqin: makeYueqin, suona: makeSuona, tanggu: makeTanggu };
      // 散落在地上的乐器（未归位）
      var scatterGroup = new T.Group();
      W.add(scatterGroup);
      var scatterDefs = [
        { id: 'jinghu', x: -3.05, z: -3.42, ry: 0.55, rz: 1.32, y: 0.08 },
        { id: 'yueqin', x: -1.45, z: -3.35, ry: -0.35, rz: 1.25, y: 0.06 },
        { id: 'suona', x: -0.05, z: -3.5, ry: 0.9, rz: 1.4, y: 0.06 },
        { id: 'tanggu', x: 1.15, z: -3.32, ry: 0.2, rz: 0, y: 0.03 }
      ];
      for (var sci = 0; sci < scatterDefs.length; sci++) {
        var scd = scatterDefs[sci];
        var sg = makers[scd.id]();
        sg.position.set(scd.x, scd.y, scd.z);
        sg.rotation.y = scd.ry;
        sg.rotation.z = scd.rz;
        sg.scale.set(1.12, 1.12, 1.12);
        scatterGroup.add(sg);
      }
      // 挂架乐器（归位后）
      var mountedGroup = new T.Group();
      mountedGroup.visible = false;
      rackGroup.add(mountedGroup);
      var mountedDefs = [
        { id: 'jinghu', x: -1.05, y: 0.64, ry: 0 },
        { id: 'yueqin', x: -0.35, y: 0.64, ry: 0 },
        { id: 'suona', x: 0.35, y: 0.66, ry: 0 },
        { id: 'tanggu', x: 1.05, y: 0.62, ry: 0 }
      ];
      for (var mdi = 0; mdi < mountedDefs.length; mdi++) {
        var md = mountedDefs[mdi];
        var mg = makers[md.id]();
        mg.position.set(md.x, md.y, 0.16);
        mg.rotation.y = md.ry;
        mg.scale.set(1.16, 1.16, 1.16);
        mountedGroup.add(mg);
      }
      var rkShadow = K.blobShadow(3.4, 1.3, 0.34); rkShadow.position.set(-1.2, 0.015, -4.55); W.add(rkShadow);
      ctx.reg('o_t5_rack', rackGroup, { anchor: [-1.2, 1.2, -4.4], radius: 2.7 });

      /* ---------- 留声机（北墙东段小桌） ---------- */
      var gramGroup = new T.Group();
      gramGroup.position.set(2.7, 0, -4.35);
      W.add(gramGroup);
      var gmTable = K.box(1.0, 0.72, 0.66, darkWood); gramGroup.add(gmTable);
      var gmTableTop = K.box(1.12, 0.06, 0.78, redWood); gmTableTop.position.y = 0.72; gramGroup.add(gmTableTop);
      var gmTableTrim = K.box(1.14, 0.025, 0.04, brass); gmTableTrim.position.set(0, 0.74, 0.4); gramGroup.add(gmTableTrim);
      var gmBody = K.box(0.6, 0.26, 0.48, K.std(0x6a3d22, { map: K.texLib.wood(), roughness: 0.6, emissive: 0x1a0e06, emissiveIntensity: 0.3 }));
      gmBody.position.set(-0.08, 0.78, 0.02); gramGroup.add(gmBody);
      var gmBodyTrim = K.box(0.64, 0.04, 0.52, brass); gmBodyTrim.position.set(-0.08, 0.78, 0.02); gramGroup.add(gmBodyTrim);
      // 手摇柄
      var gmCrankArm = K.box(0.035, 0.035, 0.26, brass); gmCrankArm.position.set(0.27, 1.02, -0.02); gmCrankArm.rotation.y = Math.PI / 2; gramGroup.add(gmCrankArm);
      var gmCrankKnob = K.cyl(0.03, 0.03, 0.09, darkWood, 8); gmCrankKnob.rotation.x = Math.PI / 2; gmCrankKnob.position.set(0.38, 1.0, 0.11); gramGroup.add(gmCrankKnob);
      // 唱盘与唱片
      var gmPlatter = K.cyl(0.21, 0.21, 0.025, iron, 18); gmPlatter.position.set(-0.08, 1.04, 0.02); gramGroup.add(gmPlatter);
      var recordGroup = new T.Group();
      recordGroup.position.set(-0.08, 1.07, 0.02);
      gramGroup.add(recordGroup);
      var recDisc = K.cyl(0.19, 0.19, 0.014, K.std(0x141213, { roughness: 0.32, metalness: 0.25, emissive: 0x050505, emissiveIntensity: 0.3 }), 22); recordGroup.add(recDisc);
      var recLabel = K.cyl(0.065, 0.065, 0.017, K.std(0xb3261e, { roughness: 0.6, emissive: 0x3a0806, emissiveIntensity: 0.45 }), 14); recLabel.position.y = 0.001; recordGroup.add(recLabel);
      var recLabelDot = K.cyl(0.012, 0.012, 0.02, brass, 8); recLabelDot.position.y = 0.002; recordGroup.add(recLabelDot);
      var recMark = K.box(0.14, 0.004, 0.02, K.std(0xd8c7a2, { roughness: 0.7 })); recMark.position.set(0.09, 0.018, 0); recordGroup.add(recMark);
      // 唱臂
      var gmArm = K.box(0.02, 0.02, 0.32, brass); gmArm.position.set(0.06, 1.09, 0.14); gmArm.rotation.y = 0.55; gramGroup.add(gmArm);
      var gmArmHead = K.box(0.06, 0.03, 0.06, brass); gmArmHead.position.set(0.18, 1.08, 0.02); gramGroup.add(gmArmHead);
      // 铜喇叭
      var hornGroup = new T.Group();
      hornGroup.position.set(-0.3, 1.02, -0.12);
      gramGroup.add(hornGroup);
      var hornPts = [];
      var prof = [[0.035, 0], [0.045, 0.06], [0.062, 0.14], [0.1, 0.22], [0.16, 0.29], [0.24, 0.34], [0.32, 0.375], [0.345, 0.39]];
      for (var hpi = 0; hpi < prof.length; hpi++) hornPts.push(new T.Vector2(prof[hpi][0], prof[hpi][1]));
      var hornGeo = new T.LatheGeometry(hornPts, 18);
      var hornMat = K.std(0xc9a24a, {
        metalness: 0.72, roughness: 0.28, side: T.DoubleSide,
        emissive: 0x3a2808, emissiveIntensity: 0.35
      });
      var hornMesh = new T.Mesh(hornGeo, hornMat);
      hornMesh.rotation.x = 0.9;
      hornMesh.rotation.z = -0.32;
      hornMesh.position.set(0.02, 0.0, 0.0);
      hornGroup.add(hornMesh);
      var hornInner = new T.Mesh(new T.CircleGeometry(0.315, 18), K.std(0x8a5a18, { roughness: 0.45, metalness: 0.5, side: T.DoubleSide, emissive: 0x3a2408, emissiveIntensity: 0.4 }));
      hornInner.rotation.x = -Math.PI / 2;
      hornInner.position.set(0, 0.386, 0);
      hornMesh.add(hornInner);
      var hornRim = new T.Mesh(new T.TorusGeometry(0.335, 0.02, 8, 22), brassBright);
      hornRim.rotation.x = Math.PI / 2;
      hornRim.position.set(0, 0.388, 0);
      hornMesh.add(hornRim);
      var gmGlowMat = K.basic(0xffd68a, { map: glowTex, transparent: true, opacity: 0.18, depthWrite: false });
      var gmGlow = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), gmGlowMat);
      gmGlow.rotation.x = -Math.PI / 2; gmGlow.position.set(0.1, 1.24, 0.05);
      gramGroup.add(gmGlow);
      var gmShadow = K.blobShadow(1.6, 1.15, 0.34); gmShadow.position.set(0, 0.015, 0); gramGroup.add(gmShadow);
      var gramLight = new T.PointLight(0xffcf8a, 0.42, 6, 1.8);
      gramLight.position.set(2.75, 1.55, -3.85);
      W.add(gramLight);
      ctx.reg('o_t5_gramophone', gramGroup, { anchor: [2.7, 1.25, -3.8], radius: 2.0 });

      /* ---------- 工尺谱谱架（房间中偏东） ---------- */
      var scoreGroup = new T.Group();
      scoreGroup.position.set(1.6, 0, -1.2);
      W.add(scoreGroup);
      var scBase = K.box(0.62, 0.09, 0.5, redWood); scoreGroup.add(scBase);
      var scBaseTop = K.box(0.68, 0.03, 0.56, darkWood); scBaseTop.position.y = 0.09; scoreGroup.add(scBaseTop);
      var scPost = K.box(0.09, 0.95, 0.09, darkWood); scPost.position.set(0, 0.1, 0); scoreGroup.add(scPost);
      var scBoard = K.box(0.74, 0.56, 0.07, darkWood);
      scBoard.position.set(0, 1.02, 0.02);
      scBoard.rotation.x = 0.16;
      scoreGroup.add(scBoard);
      var scTex = K.tex('nt_t5_score', 256, 200, function (c, w, h) {
        c.fillStyle = '#dccdaa'; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 50; i++) {
          c.fillStyle = 'rgba(110,82,48,' + Math.random() * 0.12 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 3);
        }
        c.strokeStyle = '#7a1a14'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#5a1812'; c.font = '700 25px ' + FONT; c.textAlign = 'center';
        c.fillText('工尺谱', w / 2, 38);
        c.fillStyle = '#2e1c12'; c.font = '700 22px ' + FONT;
        c.fillText('锣鼓经', w / 2, 74);
        c.font = '700 26px ' + FONT;
        c.fillText('仓才仓才', w / 2, 116);
        c.fillText('仓才乙台仓', w / 2, 156);
      });
      var scPage = K.plane(0.66, 0.48, K.std(0xffffff, { map: scTex, roughness: 0.9, emissive: 0x241c0e, emissiveIntensity: 0.55 }));
      scPage.position.set(0, 1.07, 0.075);
      scPage.rotation.x = 0.16;
      scoreGroup.add(scPage);
      var scShadow = K.blobShadow(0.95, 0.8, 0.3); scShadow.position.set(0, 0.015, 0.04); scoreGroup.add(scShadow);
      ctx.reg('o_t5_score', scoreGroup, { anchor: [1.6, 1.15, -0.85], radius: 2.0 });

      /* ---------- 乐池地灯（南段一排四盏） ---------- */
      var bandGroup = new T.Group();
      W.add(bandGroup);
      var lampX = [-2.1, -0.7, 0.7, 2.1];
      var lampZ = 2.5;
      var lampRail = K.box(5.1, 0.1, 0.16, darkWood);
      lampRail.position.set(0, 0, lampZ + 0.18);
      bandGroup.add(lampRail);
      var lampItems = [];
      for (var li = 0; li < 4; li++) {
        var lg = new T.Group();
        lg.position.set(lampX[li], 0, lampZ);
        bandGroup.add(lg);
        var lbase = K.cyl(0.14, 0.17, 0.08, iron, 10); lg.add(lbase);
        var lcup = K.cyl(0.11, 0.08, 0.1, brass, 10); lcup.position.y = 0.08; lg.add(lcup);
        var lglassMat = K.std(0xffe2b0, {
          roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.72,
          emissive: CANDLE, emissiveIntensity: 0.08
        });
        var lglass = K.cyl(0.088, 0.105, 0.22, lglassMat, 12); lglass.position.y = 0.16; lg.add(lglass);
        var lcoreMat = K.basic(0xffd68a, { map: glowTex, transparent: true, opacity: 0.1, depthWrite: false });
        var lcore = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), lcoreMat);
        lcore.position.set(0, 0.3, 0.11); lg.add(lcore);
        var lcap = K.cyl(0.07, 0.1, 0.07, brass, 10); lcap.position.y = 0.38; lg.add(lcap);
        var lglowMat = K.basic(0xffcf8a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
        var lglow = new T.Mesh(new T.PlaneGeometry(1.55, 1.55), lglowMat);
        lglow.rotation.x = -Math.PI / 2; lglow.position.set(0, 0.03, 0); lg.add(lglow);
        lampItems.push({ group: lg, glassMat: lglassMat, coreMat: lcoreMat, glowMat: lglowMat, cur: 0 });
      }
      var lampBankLight = new T.PointLight(CANDLE, 0, 10, 1.7);
      lampBankLight.position.set(0, 1.3, 2.2);
      W.add(lampBankLight);
      ctx.reg('o_t5_bandlights', bandGroup, { anchor: [0, 0.6, 2.5], radius: 2.4 });

      /* ---------- 祖师堂门（北墙东端） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(5.35, 0, -5.34);
      W.add(doorGroup);
      var doorVoid = K.plane(1.62, 2.2, K.basic(0x060404 /* 深色门洞 */));
      doorVoid.position.set(0, 0.02, 0.02);
      doorGroup.add(doorVoid);
      var dFrameL = K.box(0.14, 2.36, 0.18, darkWood); dFrameL.position.set(-0.82, 0, 0.04); doorGroup.add(dFrameL);
      var dFrameR = K.box(0.14, 2.36, 0.18, darkWood); dFrameR.position.set(0.82, 0, 0.04); doorGroup.add(dFrameR);
      var dFrameT = K.box(1.78, 0.16, 0.18, darkWood); dFrameT.position.set(0, 2.34, 0.04); doorGroup.add(dFrameT);
      var dPlaque = K.plane(0.72, 0.44, K.std(0xffffff, {
        map: K.textTex('nt_t5_doorplaque', '祖师堂', {
          w: 192, h: 112, bg: '#1c1110', color: '#f0cf7a', fontSize: 46, pad: 8,
          border: '#8a6a2a', borderWidth: 4, font: FONT
        }),
        roughness: 0.8, emissive: 0x2a1d08, emissiveIntensity: 0.5
      }));
      dPlaque.position.set(0, 2.02, 0.14);
      doorGroup.add(dPlaque);
      var doorHinge = new T.Group();
      doorHinge.position.set(-0.8, 0, 0.07);
      doorGroup.add(doorHinge);
      var doorPanel = K.box(1.58, 2.2, 0.07, redWood); doorPanel.position.set(0.8, 0, 0); doorHinge.add(doorPanel);
      var doorInset = K.box(1.24, 0.82, 0.03, K.std(0x3a2418, { roughness: 0.82 })); doorInset.position.set(0.8, 0.22, 0.05); doorHinge.add(doorInset);
      var doorInset2 = K.box(1.24, 0.72, 0.03, K.std(0x3a2418, { roughness: 0.82 })); doorInset2.position.set(0.8, 1.24, 0.05); doorHinge.add(doorInset2);
      var doorRing = new T.Mesh(new T.TorusGeometry(0.09, 0.022, 6, 14), brass);
      doorRing.position.set(1.36, 1.12, 0.1);
      doorHinge.add(doorRing);
      var doorLock = K.box(0.08, 0.24, 0.07, brass); doorLock.position.set(1.28, 1.0, 0.11); doorHinge.add(doorLock);
      var doorGlowMat = K.basic(0xffb463, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var doorGlow = new T.Mesh(new T.PlaneGeometry(2.6, 2.2), doorGlowMat);
      doorGlow.position.set(0, 0.05, 0.12);
      doorGroup.add(doorGlow);
      var doorLight = new T.PointLight(CANDLE, 0, 6, 1.7);
      doorLight.position.set(5.2, 1.5, -4.55);
      W.add(doorLight);
      ctx.reg('o_t5_door', doorGroup, { anchor: [5.35, 1.25, -4.75], radius: 2.0 });

      /* ---------- 西墙乐谱匣 / 角落杂物 ---------- */
      var chest = K.box(0.7, 0.62, 1.5, redWood);
      chest.position.set(-6.08, 0, -0.9);
      W.add(chest);
      var chestTop = K.box(0.76, 0.06, 1.58, darkWood); chestTop.position.set(-6.08, 0.62, -0.9); W.add(chestTop);
      var chestBand1 = K.box(0.74, 0.66, 0.06, brass); chestBand1.position.set(-6.08, 0, -1.4); W.add(chestBand1);
      var chestBand2 = K.box(0.74, 0.66, 0.06, brass); chestBand2.position.set(-6.08, 0, -0.4); W.add(chestBand2);
      // 东墙边空鼓架 / 板凳
      var bench = K.box(1.1, 0.4, 0.36, darkWood); bench.position.set(5.85, 0, 0.9); bench.rotation.y = Math.PI / 2; W.add(bench);
      var benchSeat = K.box(1.16, 0.05, 0.42, redWood); benchSeat.position.set(5.85, 0.4, 0.9); benchSeat.rotation.y = Math.PI / 2; W.add(benchSeat);

      /* ---------- 灯光 ---------- */
      var roomWarm = new T.PointLight(CANDLE, 1.32, 12, 1.7);
      roomWarm.position.set(-0.6, 2.15, 0.6);
      W.add(roomWarm);
      var westFill = new T.PointLight(0xffc890, 0.58, 8.5, 1.7);
      westFill.position.set(-4.4, 2.0, -1.4);
      W.add(westFill);
      var eastCold = new T.PointLight(0x7f9ab4, 0.66, 10.5, 1.7);
      eastCold.position.set(4.0, 2.05, -1.2);
      W.add(eastCold);
      var rackFill = new T.PointLight(0xffc27a, 0.8, 9, 1.7);
      rackFill.position.set(-0.6, 2.0, -3.0);
      W.add(rackFill);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 58, mode: 'dust', color: 0xd8c8ac, size: 0.03, opacity: 0.16,
        area: { x: 0, z: 0, y: 2.1, w: 11, d: 8.5, h: 2.0 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var musicDone = false, bandDone = false;
      var prevMusicDone = false, prevBandDone = false;
      var instCur = 0, bandCur = 0, doorCur = 0, recordAngle = 0;
      var LAMP_INIT = [true, false, true, false];
      var lampState = [false, false, false, false];

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        musicDone = !!(fl.t5_music_done || so.p5_1);
        bandDone = !!(fl.t5_band_done || so.p5_2);
        if (musicDone && !prevMusicDone) { try { if (window.ESAudio) window.ESAudio.play('jinghu'); } catch (e) {} }
        if (bandDone && !prevBandDone) { try { if (window.ESAudio) window.ESAudio.play('gramophone'); } catch (e) {} }
        prevMusicDone = musicDone;
        prevBandDone = bandDone;
        for (var i = 0; i < 4; i++) lampState[i] = bandDone ? true : !!LAMP_INIT[i];
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        // 乐器归位 / 暗屉
        instCur += ((musicDone ? 1 : 0) - instCur) * Math.min(1, dt * 3.2);
        var e = instCur * instCur * (3 - 2 * instCur);
        scatterGroup.visible = e < 0.5;
        mountedGroup.visible = e >= 0.5;
        drawerGroup.position.z = 0.02 + 0.36 * e;
        luochuiGroup.visible = e > 0.62;
        drGlowMat.opacity = e * 0.44;
        drLight.intensity = e * 1.15;

        // 地灯
        bandCur += ((bandDone ? 1 : 0) - bandCur) * Math.min(1, dt * 2.4);
        var litSum = 0;
        for (var li = 0; li < 4; li++) {
          var it = lampItems[li];
          var target = lampState[li] ? 1 : 0;
          it.cur += (target - it.cur) * Math.min(1, dt * 4.2);
          var flick = 0.92 + Math.sin(t * 7.6 + li * 1.4) * 0.06 + Math.sin(t * 14.3 + li) * 0.03;
          var lit = Math.max(0, it.cur) * flick;
          litSum += lit;
          it.glassMat.emissiveIntensity = 0.08 + lit * 2.6;
          it.glassMat.opacity = 0.72 - lit * 0.25;
          it.coreMat.opacity = lit * 0.85;
          it.glowMat.opacity = lit * 0.62;
        }
        lampBankLight.intensity = litSum * 0.72;

        // 留声机
        if (bandDone) recordAngle += dt * 2.4;
        recordGroup.rotation.y = recordAngle;
        gmGlowMat.opacity = 0.24 + bandCur * 0.38 + Math.sin(t * 2.2) * 0.03;
        hornMat.emissiveIntensity = 0.35 + bandCur * 0.75 + Math.sin(t * 3.1) * 0.04;
        gramLight.intensity = 0.42 + bandCur * (0.9 + Math.sin(t * 8.2) * 0.08);
        // 留声机随唱片微颤
        gramGroup.rotation.z = bandDone ? Math.sin(t * 6.4) * 0.004 : 0;

        // 祖师堂门
        doorCur += (((bandDone && musicDone) ? 1 : 0) - doorCur) * Math.min(1, dt * 2.2);
        var de = doorCur * doorCur * (3 - 2 * doorCur);
        doorHinge.rotation.y = 1.15 * de;
        doorLock.visible = de < 0.2;
        doorGlowMat.opacity = de * 0.46;
        doorLight.intensity = de * 1.05;

        // 室内灯呼吸 / 门开后的暖光
        roomWarm.intensity = 1.32 + Math.sin(t * 1.3) * 0.045 + bandCur * 0.24 + de * 0.14;
        westFill.intensity = 0.58 + Math.sin(t * 1.1 + 0.7) * 0.025;
        eastCold.intensity = 0.66 + Math.sin(t * 1.5 + 0.4) * 0.03;
        rackFill.intensity = 0.8 + Math.sin(t * 1.2 + 1.2) * 0.035 + e * 0.12;

        dust.userData.update(dt);
      });
    }
  };
})(window);
